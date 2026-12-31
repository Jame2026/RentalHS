import { beforeEach, expect, it, vi } from "vitest";
import { authConfig } from "../../auth/auth.config";
import { prisma } from "../../database/prisma";
import { logActivity, logAuthActivity } from "../audit-logs/activity.service";
import { signUp } from "../users/user.signup";
import { disableAccount } from "./account.service";
import { resetPassword } from "./recovery.service";
import { passwordSignIn } from "./session.service";
import { matchSocialAccount } from "./social.service";

const { db, tx } = vi.hoisted(() => {
  const tx = {
    user: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    verificationToken: { create: vi.fn(), deleteMany: vi.fn() },
    account: { createMany: vi.fn() },
    session: { create: vi.fn(), deleteMany: vi.fn() },
  };
  const db = {
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    user: { findUnique: vi.fn(), findFirst: vi.fn() },
    verificationToken: { findUnique: vi.fn() },
    account: { findUnique: vi.fn() },
    session: { findFirst: vi.fn(), deleteMany: vi.fn() },
  };
  return { db, tx };
});

vi.mock("../../database/prisma", () => ({ prisma: db, ownerPrisma: db }));
vi.mock("../../config/env", () => ({
  configuredProviders: () => ({ google: true, apple: true }),
  env: { demo: false, ownerGithubId: "external" },
}));
vi.mock("../../auth/password", () => ({
  hashPassword: async () => "private-hash",
  matchesPassword: async (password: string) => password === "correct",
}));
vi.mock("./security", () => ({
  lockUser: async () => true,
  throttle: async () => true,
  digest: () => "private-digest",
  secret: () => "private-token",
  revokeAll: vi.fn(),
  sessionSeconds: 3600,
  rememberedSeconds: 7200,
}));
vi.mock("../users/user.mail", () => ({ deliverLink: vi.fn() }));
vi.mock("../audit-logs/activity.service", () => ({
  logActivity: vi.fn(),
  logAuthActivity: vi.fn(),
}));

const email = "private@example.test";
const user = { id: "local", name: "Test", email, passwordHash: "private-hash", emailVerified: new Date() };
const self = { actorId: user.id, recordId: user.id };
const { jwt } = authConfig.callbacks;
type JwtInput = Parameters<typeof jwt>[0];

beforeEach(() => {
  vi.resetAllMocks();
  db.user.findUnique.mockResolvedValue(user);
  db.user.findFirst.mockResolvedValue(user);
  tx.user.findUniqueOrThrow.mockImplementation(async ({ where }) => ({ ...user, id: where.id }));
  db.account.findUnique.mockResolvedValue({ userId: user.id, user: { disabledAt: null } });
  db.session.findFirst.mockResolvedValue({ expires: new Date(Date.now() + 60000) });
});

it.each(["credentials", "github", "google", "apple"])("logs %s once with the local ID, not on refresh", async (provider) => {
  const credentials = provider === "credentials";
  const signedIn = credentials ? await passwordSignIn({ email, password: "correct" }) : { id: "external" };
  const token = await jwt({
    token: { sub: signedIn?.id },
    user: signedIn,
    account: { provider, providerAccountId: "external", type: credentials ? "credentials" : "oauth" },
    trigger: "signIn",
  } as JwtInput);
  expect(token).toBeTruthy();
  await jwt({ token } as JwtInput);
  expect(logAuthActivity).toHaveBeenCalledExactlyOnceWith(db, {
    action: "auth.sign_in",
    matchedUserId: provider === "github" ? "default-owner" : user.id,
  });
});

it.each([user.id, null])("logs a rejected password with only the matched ID (%s)", async (matchedUserId) => {
  if (!matchedUserId) db.user.findUnique.mockResolvedValue(null);
  expect(await passwordSignIn({ email, password: "incorrect" })).toBeNull();
  expect(logAuthActivity).toHaveBeenCalledExactlyOnceWith(db, { action: "auth.sign_in.failed", matchedUserId });
});

it("logs sign-out only when the session was removed", async () => {
  db.session.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 });
  const event = { token: { sid: "private-token", sub: user.id } };
  await authConfig.events.signOut(event);
  await authConfig.events.signOut(event);
  expect(db.session.deleteMany).toHaveBeenCalledWith({ where: { sessionToken: "private-digest", userId: user.id } });
  expect(logAuthActivity).toHaveBeenCalledExactlyOnceWith(db, { action: "auth.sign_out", matchedUserId: user.id });
});

it("logs creation but not a repeat sign-up or link refresh", async () => {
  tx.user.create.mockResolvedValue(user);
  tx.user.findFirst.mockResolvedValueOnce(null).mockResolvedValue(user);
  tx.user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 });
  for (let i = 0; i < 3; i++) await signUp(prisma, { email, name: user.name, phone: "" }, "en");
  expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, { ...self, action: "user.create" });
});

it("logs only the first disable with the admin as actor", async () => {
  tx.user.findFirst.mockResolvedValue({ id: "admin" });
  tx.user.findUnique.mockResolvedValueOnce({ disabledAt: null }).mockResolvedValue({ disabledAt: new Date() });
  await disableAccount("admin", user.id);
  await disableAccount("admin", user.id);
  expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, {
    actorId: "admin", recordId: user.id, action: "user.deactivate",
    before: { active: true }, after: { active: false },
  });
});

it("logs only a claimed reset, without password or link material", async () => {
  db.verificationToken.findUnique.mockResolvedValue({ identifier: "reset:local", expires: new Date(Date.now() + 60000) });
  tx.verificationToken.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 });
  tx.user.updateMany.mockResolvedValue({ count: 1 });
  await resetPassword("private-token", "private-password");
  await expect(resetPassword("private-token", "private-password")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, { ...self, action: "user.password.reset.complete" });
});

it("does not audit a lost social link race or an existing link", async () => {
  const account = { provider: "apple", providerAccountId: "external", type: "oidc" } as const;
  tx.account.createMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 });
  for (let i = 0; i < 2; i++) {
    db.account.findUnique.mockResolvedValueOnce(null);
    await matchSocialAccount(account, { email, email_verified: true });
  }
  await matchSocialAccount(account, undefined);
  expect(tx.auditLog.create).toHaveBeenCalledOnce();
  expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, { ...self, action: "user.account.link" });
});
