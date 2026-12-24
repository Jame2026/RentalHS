import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  service: null as null | ReturnType<typeof vi.fn>,
  smtp: null as null | ReturnType<typeof vi.fn>,
  user: { id: "u", name: "Test User" } as { id: string; name: string } | null,
  verified: true,
  create: vi.fn(),
  deleteMany: vi.fn(),
}));

vi.mock("../../integrations/email/recovery", () => ({
  recoveryDelivery: () => state.service,
}));
vi.mock("../../integrations/email/smtp", () => ({
  mailSender: () => state.smtp,
}));
vi.mock("../../lib/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("./security", () => ({
  digest: (text: string) => "hash:" + text,
  secret: () => "synthetic-token",
  throttle: async () => true,
  lockUser: async () => true,
  revokeAll: async () => {},
}));
vi.mock("../../database/prisma", () => {
  const tx = {
    user: {
      findUnique: async () => state.user,
      findFirst: async () => (state.verified ? state.user : null),
    },
    verificationToken: { create: state.create, deleteMany: state.deleteMany },
  };
  return {
    prisma: {
      ...tx,
      $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    },
  };
});

import { requestRecovery } from "./recovery.service";

const email = "person@example.test";

describe("forgot password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("AUTH_URL", "https://rent.example.test");
    state.service = null;
    state.smtp = vi.fn(async () => {});
    state.user = { id: "u", name: "Test User" };
    state.verified = true;
  });

  it("emails the link over SMTP in the visitor's language", async () => {
    await requestRecovery(email, "km");
    expect(state.smtp).toHaveBeenCalledOnce();
    const mail = state.smtp!.mock.calls[0][0];
    expect(mail.to).toBe(email);
    expect(mail.text).toContain(
      "https://rent.example.test/km/reset-password#token=synthetic-token",
    );
    expect(mail.text).not.toContain("administrator");
    // Only the hash is stored.
    expect(state.create.mock.calls[0][0].data.token).toBe(
      "hash:synthetic-token",
    );
  });

  it("prefers the recovery service when one is set", async () => {
    state.service = vi.fn(async () => {});
    await requestRecovery(email, "en");
    expect(state.service).toHaveBeenCalledOnce();
    expect(state.smtp).not.toHaveBeenCalled();
  });

  it("sends nothing to unknown or unverified addresses", async () => {
    state.verified = false;
    await requestRecovery(email, "en");
    state.user = null;
    await requestRecovery(email, "en");
    expect(state.smtp).not.toHaveBeenCalled();
    expect(state.create).not.toHaveBeenCalled();
  });

  it("voids the link when the email cannot be sent", async () => {
    state.smtp = vi.fn(async () => {
      throw Error("refused");
    });
    await expect(requestRecovery(email, "en")).rejects.toThrow();
    expect(state.deleteMany).toHaveBeenLastCalledWith({
      where: { token: "hash:synthetic-token" },
    });
  });

  it("issues no link without any way to send it", async () => {
    state.smtp = null;
    await requestRecovery(email, "en");
    expect(state.create).not.toHaveBeenCalled();
  });
});
