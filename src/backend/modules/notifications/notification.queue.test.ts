import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  createSenderRegistry,
  senderAvailability,
  type NotificationSender,
  type NotificationSenderRegistry,
  type NotificationSendResult,
} from "../../integrations/notifications";
import { sanitizeErrorMessage } from "../../integrations/notifications/sender";
import { getChannelAvailability } from "./notification.channels";
import {
  MAX_AUTO_RETRIES,
  processPendingNotifications,
  RETRY_DELAYS_MS,
} from "./notification.queue";

type FakeLog = {
  id: string;
  type: "payment_reminder";
  channel: "email" | "telegram" | "sms";
  contact: string;
  language: string;
  message: string;
  status: "waiting" | "sent" | "failed";
  failureCode: string | null;
  technicalError: string | null;
  attemptCount: number;
  nextAttemptAt: Date | null;
  lockedAt: Date | null;
  lockedBy: string | null;
  sentAt: Date | null;
  createdAt: Date;
};

type FakeAttempt = {
  id: string;
  logId: string;
  attemptNo: number;
  channel: "email" | "telegram" | "sms";
  contact: string;
  status: "waiting" | "sent" | "failed";
  providerMessageId: string | null;
  error: string | null;
  attemptedById: string | null;
  attemptedAt: Date;
};

function createFakeDb(initialLogs: FakeLog[]) {
  const logs = new Map(initialLogs.map((l) => [l.id, { ...l }]));
  const attempts: FakeAttempt[] = [];
  let seq = 1;

  const db = {
    notificationLog: {
      findMany: async ({ where }: { where: { status?: string } }) =>
        Array.from(logs.values()).filter((l) =>
          where.status ? l.status === where.status : true,
        ),
      findUnique: async ({ where }: { where: { id: string } }) =>
        logs.get(where.id) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status: string };
        data: Partial<FakeLog>;
      }) => {
        const log = logs.get(where.id);
        if (!log || log.status !== where.status) return { count: 0 };
        Object.assign(log, data);
        return { count: 1 };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<Omit<FakeLog, "attemptCount">> & {
          attemptCount?: number | { increment: number };
        };
      }) => {
        const log = logs.get(where.id);
        if (!log) throw new Error("not found");
        const { attemptCount, ...rest } = data;
        Object.assign(log, rest);
        if (typeof attemptCount === "number") {
          log.attemptCount = attemptCount;
        } else if (attemptCount && typeof attemptCount === "object") {
          log.attemptCount += attemptCount.increment;
        }
        return log;
      },
    },
    notificationAttempt: {
      findFirst: async ({ where }: { where: { logId: string } }) =>
        attempts
          .filter((a) => a.logId === where.logId)
          .sort((a, b) => b.attemptNo - a.attemptNo)[0] ?? null,
      findMany: async ({ where }: { where: { logId: string } }) =>
        attempts
          .filter((a) => a.logId === where.logId)
          .sort((a, b) => b.attemptNo - a.attemptNo),
      create: async ({ data }: { data: Omit<FakeAttempt, "id" | "providerMessageId" | "error" | "attemptedById"> }) => {
        const record: FakeAttempt = {
          id: `att-${seq++}`,
          providerMessageId: null,
          error: null,
          attemptedById: null,
          ...data,
        };
        attempts.push(record);
        return record;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<FakeAttempt>;
      }) => {
        const attempt = attempts.find((a) => a.id === where.id);
        if (!attempt) throw new Error("attempt not found");
        Object.assign(attempt, data);
        return attempt;
      },
    },
  } as unknown as PrismaClient;

  return { db, logs, attempts };
}

function fakeSender(
  channel: "email" | "telegram" | "sms",
  handler: () => Promise<NotificationSendResult>,
  configured = true,
): NotificationSender {
  return {
    channel,
    isConfigured: () => configured,
    send: handler,
  };
}

function baseLog(overrides: Partial<FakeLog> = {}): FakeLog {
  return {
    id: "log-1",
    type: "payment_reminder",
    channel: "email",
    contact: "tenant@example.com",
    language: "en",
    message: "Reminder test message",
    status: "waiting",
    failureCode: null,
    technicalError: null,
    attemptCount: 0,
    nextAttemptAt: null,
    lockedAt: null,
    lockedBy: null,
    sentAt: null,
    createdAt: new Date("2026-12-30T01:00:00Z"),
    ...overrides,
  };
}

describe("notification sender & queue", () => {
  it("reports channel availability purely from env presence", () => {
    const empty = getChannelAvailability({} as NodeJS.ProcessEnv);
    expect(empty).toEqual({ email: false, telegram: false, sms: false });

    const configured = senderAvailability(
      createSenderRegistry({
        NODE_ENV: "test",
        SMTP_HOST: "smtp.example.com",
        SMTP_FROM: "noreply@example.com",
        TELEGRAM_BOT_TOKEN: "123:abc",
      }),
    );
    expect(configured).toEqual({ email: true, telegram: true, sms: false });
  });

  it("redacts bot tokens and bearer secrets from stored error strings", () => {
    const cleaned = sanitizeErrorMessage(
      "POST https://api.telegram.org/bot123456:SECRET_XYZ/sendMessage Bearer super-secret-key",
    );
    expect(cleaned).not.toContain("SECRET_XYZ");
    expect(cleaned).not.toContain("super-secret-key");
    expect(cleaned).toContain("bot[REDACTED]");
    expect(cleaned).toContain("Bearer [REDACTED]");
  });

  it("marks a log sent when the provider accepts it", async () => {
    const { db, logs, attempts } = createFakeDb([baseLog()]);
    const registry: NotificationSenderRegistry = {
      email: fakeSender("email", async () => ({
        ok: true,
        providerMessageId: "msg-123",
      })),
      telegram: fakeSender("telegram", async () => ({
        ok: true,
        providerMessageId: null,
      }), false),
      sms: fakeSender("sms", async () => ({
        ok: true,
        providerMessageId: null,
      }), false),
    };

    const now = new Date("2026-12-30T01:00:00Z");
    const res = await processPendingNotifications(db, registry, { now });
    expect(res).toEqual({ processed: 1, sent: 1, failed: 0, retrying: 0 });
    expect(logs.get("log-1")?.status).toBe("sent");
    expect(logs.get("log-1")?.sentAt).toEqual(now);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].providerMessageId).toBe("msg-123");
  });

  it("retries a temporary error 3 times with increasing delays, then marks Failed", async () => {
    const { db, logs, attempts } = createFakeDb([baseLog()]);
    const registry: NotificationSenderRegistry = {
      email: fakeSender("email", async () => ({
        ok: false,
        retryable: true,
        failureCode: "temporary_error",
        technicalError: "ETIMEDOUT",
      })),
      telegram: fakeSender("telegram", async () => ({
        ok: true,
        providerMessageId: null,
      }), false),
      sms: fakeSender("sms", async () => ({
        ok: true,
        providerMessageId: null,
      }), false),
    };

    let currentTime = new Date("2026-12-30T01:00:00Z");
    for (let i = 0; i < MAX_AUTO_RETRIES; i++) {
      const res = await processPendingNotifications(db, registry, {
        now: currentTime,
      });
      expect(res.retrying).toBe(1);
      const log = logs.get("log-1")!;
      expect(log.status).toBe("waiting");
      expect(log.nextAttemptAt).toEqual(
        new Date(currentTime.getTime() + RETRY_DELAYS_MS[i]),
      );
      currentTime = log.nextAttemptAt!;
    }

    // Final attempt after 3 retries fails permanently.
    const finalRes = await processPendingNotifications(db, registry, {
      now: currentTime,
    });
    expect(finalRes.failed).toBe(1);
    expect(logs.get("log-1")?.status).toBe("failed");
    expect(logs.get("log-1")?.failureCode).toBe("temporary_error");
    expect(attempts).toHaveLength(MAX_AUTO_RETRIES + 1);
  });

  it("marks an invalid contact Failed immediately without automatic retries", async () => {
    const { db, logs, attempts } = createFakeDb([
      baseLog({ contact: "not-an-email" }),
    ]);
    const registry: NotificationSenderRegistry = {
      email: fakeSender("email", async () => ({
        ok: false,
        retryable: false,
        failureCode: "invalid_contact",
        technicalError: "Invalid email format",
      })),
      telegram: fakeSender("telegram", async () => ({
        ok: true,
        providerMessageId: null,
      }), false),
      sms: fakeSender("sms", async () => ({
        ok: true,
        providerMessageId: null,
      }), false),
    };

    const res = await processPendingNotifications(db, registry);
    expect(res).toEqual({ processed: 1, sent: 0, failed: 1, retrying: 0 });
    expect(logs.get("log-1")?.status).toBe("failed");
    expect(logs.get("log-1")?.failureCode).toBe("invalid_contact");
    expect(logs.get("log-1")?.nextAttemptAt).toBeNull();
    expect(attempts).toHaveLength(1);
  });
});
