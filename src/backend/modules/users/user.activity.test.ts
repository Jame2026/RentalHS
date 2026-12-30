import type { PrismaClient } from "@prisma/client";
import { beforeEach, expect, it, vi } from "vitest";
import { userUpdateSchema } from "@/shared/schemas/user-admin.schema";
import { logActivity } from "../audit-logs/activity.service";
import { sendPasswordReset, setUserActive, updateUser } from "./user.actions";

vi.mock("../audit-logs/activity.service", () => ({ logActivity: vi.fn() }));
vi.mock("./user.mail", () => ({ deliverLink: vi.fn() }));
vi.mock("../auth/security", () => ({
  lockUser: async () => true,
  throttle: async () => true,
  secret: () => "private-token",
  digest: () => "private-digest",
}));
vi.mock("./user.repository", () => ({
  lockActiveSuperAdmins: async () => 2,
  findManaged: async () => ({
    user: { id: "target", role: "staff", active: true },
    raw: { invitation_pending: false },
  }),
}));

const actor = {
  userId: "admin",
  organizationId: "org",
  role: "owner",
} as const;
const input = {
  name: "Test",
  email: "test@example.com",
  phone: "",
  role: "staff",
} as const;
const options = { locale: "en", photo: null };
const tx = {
  user: {
    findUniqueOrThrow: async () => ({
      ...input,
      emailVerified: new Date(),
      phone: null,
    }),
    update: vi.fn(),
  },
  role: { findMany: async () => [{ code: "manager", id: "m" }] },
  userRole: { deleteMany: vi.fn(), create: vi.fn() },
  organizationMember: { findUnique: vi.fn(), create: vi.fn() },
  property: { findMany: async () => [] },
  membership: { deleteMany: vi.fn(), createMany: vi.fn() },
  auditLog: { create: vi.fn() },
  verificationToken: { deleteMany: vi.fn(), create: vi.fn() },
};
const db = {
  $transaction: (run: (client: typeof tx) => unknown) => run(tx),
} as unknown as PrismaClient;
const scope = { actorId: "admin", organizationId: "org", recordId: "target" };

beforeEach(() => {
  vi.clearAllMocks();
});

it("skips unchanged roles, missing photos and unchanged status", async () => {
  await updateUser(
    db,
    actor,
    "target",
    { ...input, removePhoto: true },
    options,
  );
  await setUserActive(db, actor, "target", true);
  expect(tx.user.update).not.toHaveBeenCalled();
  expect(logActivity).not.toHaveBeenCalled();
});

it("requires a controlled reason before changing roles and records only the role delta", async () => {
  const change = { ...input, role: "manager" } as const;
  expect(
    userUpdateSchema.safeParse({ ...change, reason: "free text" }).success,
  ).toBe(false);
  await expect(
    updateUser(db, actor, "target", change, options),
  ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(tx.userRole.create).not.toHaveBeenCalled();
  await updateUser(
    db,
    actor,
    "target",
    { ...change, reason: "correction" },
    options,
  );
  expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, {
    ...scope,
    action: "user.role.change",
    before: { role: "staff" },
    after: { role: "manager" },
    reason: "correction",
  });
});

it("logs admin reset issuance without link material", async () => {
  await sendPasswordReset(db, actor, "target", "en");
  expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, {
    ...scope,
    action: "user.password.reset",
  });
});
