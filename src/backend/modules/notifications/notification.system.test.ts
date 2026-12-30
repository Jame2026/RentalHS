import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi, afterEach } from "vitest";
import { maskContact } from "@/shared/utils/contact-mask";
import { DEFAULT_NOTIFICATION_SETTINGS } from "@/shared/schemas/notification-settings.schema";
import {
  sendAgainNotification,
  retryFailedNotifications,
} from "./notification.actions";
import {
  enqueueNotification,
  queuePaymentReceivedNotification,
  resolveTenantChannelContact,
} from "./notification.events";
import { listNotificationLogs } from "./notification.repository";
import { runDailyNotifications } from "./notification.scheduler";
import {
  renderNotificationMessage,
  resolveNotificationLanguage,
} from "./notification.templates";

function createSystemFakeDb() {
  const logs = new Map<string, Record<string, unknown>>();
  const eventKeys = new Set<string>();
  const auditLogs: Array<Record<string, unknown>> = [];
  const invoices = new Map<
    string,
    {
      id: string;
      number: string;
      status: string;
      currency: "USD" | "KHR";
      totalMinor: bigint;
      dueDate: Date;
      contractId: string;
      paidMinor: bigint;
      tenant: {
        id: string;
        name: string;
        nameKm: string | null;
        language: string;
        preferredChannel: "email" | "telegram" | "sms" | null;
        email: string | null;
        phone: string | null;
        telegramChatId: string | null;
      };
      roomId: string;
      roomUnit: string;
      propertyId: string;
    }
  >();
  const contracts: Array<{
    id: string;
    status: string;
    endDate: Date;
    roomId: string;
    roomUnit: string;
    propertyId: string;
    tenant: {
      id: string;
      name: string;
      nameKm: string | null;
      language: string;
      preferredChannel: "email" | "telegram" | "sms" | null;
      email: string | null;
      phone: string | null;
      telegramChatId: string | null;
    };
  }> = [];
  const payments = new Map<string, Record<string, unknown>>();
  let seq = 1;

  const fake = {
    setting: {
      findUnique: async () => ({ value: DEFAULT_NOTIFICATION_SETTINGS }),
    },
    notificationLog: {
      findMany: async ({
        where,
      }: {
        where?: { propertyId?: string | { in: string[] }; status?: string };
      }) => {
        return Array.from(logs.values()).filter((l) => {
          if (where?.status && l.status !== where.status) return false;
          if (typeof where?.propertyId === "string") {
            return l.propertyId === where.propertyId;
          }
          if (
            where?.propertyId &&
            typeof where.propertyId === "object" &&
            "in" in where.propertyId
          ) {
            return where.propertyId.in.includes(String(l.propertyId));
          }
          return true;
        });
      },
      findFirst: async ({
        where,
      }: {
        where: { id: string; propertyId?: { in: string[] } };
      }) => {
        const log = logs.get(where.id);
        if (!log) return null;
        if (
          where.propertyId?.in &&
          !where.propertyId.in.includes(String(log.propertyId))
        ) {
          return null;
        }
        return {
          ...log,
          property: { name: "Test Property" },
          tenant: {
            name: "Tenant A",
            nameKm: null,
            email: "tenant@example.com",
            phone: "012000102",
            telegramChatId: null,
          },
          room: { unit: "101" },
          attempts: [],
        };
      },
      count: async ({
        where,
      }: {
        where?: { status?: string; propertyId?: string | { in: string[] } };
      }) => {
        return Array.from(logs.values()).filter((l) => {
          if (where?.status && l.status !== where.status) return false;
          if (typeof where?.propertyId === "string") {
            return l.propertyId === where.propertyId;
          }
          if (
            where?.propertyId &&
            typeof where.propertyId === "object" &&
            "in" in where.propertyId
          ) {
            return where.propertyId.in.includes(String(l.propertyId));
          }
          return true;
        }).length;
      },
      groupBy: async () => {
        const counts = new Map<string, number>();
        for (const l of logs.values()) {
          const s = String(l.status);
          counts.set(s, (counts.get(s) ?? 0) + 1);
        }
        return Array.from(counts.entries()).map(([status, count]) => ({
          status,
          _count: { _all: count },
        }));
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const eventKey = String(data.eventKey);
        if (eventKeys.has(eventKey)) {
          throw Object.assign(new Error("Unique violation"), { code: "P2002" });
        }
        eventKeys.add(eventKey);
        const id = `log-${seq++}`;
        const row = {
          id,
          createdAt: new Date(),
          scheduledAt: null,
          sentAt: null,
          attemptCount: 0,
          ...data,
        };
        logs.set(id, row);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status?: string | { in: string[] } };
        data: Record<string, unknown>;
      }) => {
        const log = logs.get(where.id);
        if (!log) return { count: 0 };
        if (typeof where.status === "string" && log.status !== where.status) {
          return { count: 0 };
        }
        if (
          where.status &&
          typeof where.status === "object" &&
          "in" in where.status &&
          !where.status.in.includes(String(log.status))
        ) {
          return { count: 0 };
        }
        Object.assign(log, data);
        return { count: 1 };
      },
    },
    $transaction: async (work: (tx: object) => Promise<unknown>) =>
      work({
        notificationLog: {
          updateMany: fake.notificationLog.updateMany,
          updateManyAndReturn: async ({
            where,
            data,
          }: {
            where: {
              AND: { OR: { id: string; attemptCount: number }[] };
              status: string;
            };
            data: Record<string, unknown>;
          }) => {
            const changed = [];
            for (const { id, attemptCount } of where.AND.OR) {
              if (logs.get(id)?.attemptCount !== attemptCount) continue;
              const result = await fake.notificationLog.updateMany({
                where: { id, status: where.status },
                data,
              });
              if (result.count) changed.push(logs.get(id));
            }
            return changed;
          },
          createManyAndReturn: async ({
            data,
            skipDuplicates,
          }: {
            data: Record<string, unknown>[];
            skipDuplicates: boolean;
          }) => {
            const created = [];
            for (const row of data) {
              if (!skipDuplicates || !eventKeys.has(String(row.eventKey)))
                created.push(await fake.notificationLog.create({ data: row }));
            }
            return created;
          },
        },
        property: {
          findUniqueOrThrow: async () => ({ organizationId: "org" }),
        },
        user: {
          findUniqueOrThrow: async () => ({
            name: "Manager",
            roles: [],
            memberships: [],
            organizations: [{ organizationId: "org", role: "manager" }],
          }),
        },
        activityLog: {
          create: async ({ data }: { data: Record<string, unknown> }) => {
            auditLogs.push(data);
            return data;
          },
        },
      }),
    invoice: {
      findMany: async () =>
        Array.from(invoices.values()).map((inv) => ({
          ...inv,
          allocations:
            inv.paidMinor > 0n ? [{ amount: Number(inv.paidMinor) / 100 }] : [],
          contract: {
            roomId: inv.roomId,
            room: { unit: inv.roomUnit, propertyId: inv.propertyId },
            tenants: [{ tenant: inv.tenant }],
          },
        })),
      findUnique: async ({ where }: { where: { id: string } }) => {
        const inv = invoices.get(where.id);
        if (!inv) return null;
        return {
          ...inv,
          allocations:
            inv.paidMinor > 0n ? [{ amount: Number(inv.paidMinor) / 100 }] : [],
        };
      },
    },
    contract: {
      findMany: async () =>
        contracts.map((c) => ({
          id: c.id,
          endDate: c.endDate,
          roomId: c.roomId,
          room: { unit: c.roomUnit, propertyId: c.propertyId },
          tenants: [{ tenant: c.tenant }],
        })),
    },
    payment: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        payments.get(where.id) ?? null,
    },
  };
  const db = fake as unknown as PrismaClient;

  return { db, logs, auditLogs, invoices, contracts, payments };
}

describe("notification system rules", () => {
  it("returns empty state and all zero stats on an empty database", async () => {
    const { db } = createSystemFakeDb();
    const res = await listNotificationLogs(
      db,
      ["prop-1"],
      { page: 1 },
      {
        canSend: true,
        canViewTechnicalError: true,
        contactsMasked: false,
        ownerPropertyIds: new Set(["prop-1"]),
      },
      { email: false, telegram: false, sms: false },
    );
    expect(res.rows).toEqual([]);
    expect(res.stats).toEqual({ total: 0, sent: 0, failed: 0, waiting: 0 });
    expect(res.failedCount).toBe(0);
  });

  it("masks contacts for staff viewers", () => {
    expect(maskContact("sms", "012 000 102")).toBe("012 *** 102");
    expect(maskContact("email", "sok.dara@example.com")).toBe(
      "s***@example.com",
    );
    expect(maskContact("telegram", "123456789")).toBe("***6789");
  });

  it("defaults to Khmer and renders safe templates without ID/bank data", () => {
    expect(resolveNotificationLanguage(null)).toBe("km");
    expect(resolveNotificationLanguage("both")).toBe("km");
    expect(resolveNotificationLanguage("en")).toBe("en");

    const en = renderNotificationMessage("payment_received", "en", {
      tenantName: "Dara",
      roomUnit: "101",
      amount: "$100.00",
      receiptNumber: "RC-001",
    });
    expect(en).toContain("Dara");
    expect(en).toContain("RC-001");
    expect(en.toLowerCase()).not.toContain("bank");

    const km = renderNotificationMessage("overdue_notice", "km", {
      tenantName: "ដារ៉ា",
      roomUnit: "101",
      amount: "$60.00",
      dueDate: "2026-12-01",
    });
    expect(km).toContain("ដារ៉ា");
    expect(km).toContain("ហួសកំណត់");
  });

  it("saves Failed without silent fallback when preferred channel has no contact", async () => {
    const { db, logs } = createSystemFakeDb();
    const tenant = {
      id: "t-1",
      name: "Dara",
      language: "en",
      preferredChannel: "telegram" as const,
      email: "dara@example.com",
      phone: "012000102",
      telegramChatId: null,
    };
    const resolved = resolveTenantChannelContact(tenant);
    expect(resolved.channel).toBe("telegram");
    expect(resolved.missingReason).toBe("telegram_not_linked");

    const res = await enqueueNotification(db, {
      propertyId: "prop-1",
      tenant,
      type: "invoice_issued",
      eventKey: "invoice_issued:inv-1",
      templateData: { amount: "$100.00", dueDate: "2027-01-05" },
    });
    expect(res.created).toBe(true);
    expect(res.status).toBe("failed");
    const saved = Array.from(logs.values())[0];
    expect(saved.channel).toBe("telegram");
    expect(saved.failureCode).toBe("telegram_not_linked");
  });

  it("creates one payment_received log after payment confirmation and swallows errors", async () => {
    const { db, payments, logs } = createSystemFakeDb();
    payments.set("pay-1", {
      id: "pay-1",
      amount: "100.00",
      currency: "USD",
      status: "paid",
      receipt: { number: "RCP-001" },
      tenant: {
        id: "t-1",
        name: "Dara",
        nameKm: null,
        propertyId: "prop-1",
        language: "en",
        preferredChannel: "email",
        email: "dara@example.com",
        phone: null,
        telegramChatId: null,
      },
      allocations: [],
    });

    await queuePaymentReceivedNotification(db, "pay-1");
    await queuePaymentReceivedNotification(db, "pay-1");
    expect(logs.size).toBe(1);
    expect(Array.from(logs.values())[0].type).toBe("payment_received");

    // Broken DB must never throw out of the post-commit hook.
    const brokenDb = {
      payment: {
        findUnique: async () => {
          throw new Error("DB down");
        },
      },
    } as unknown as PrismaClient;
    await expect(
      queuePaymentReceivedNotification(brokenDb, "pay-1"),
    ).resolves.toBeUndefined();
  });

  it("runs daily job idempotently and skips paid invoices", async () => {
    const { db, invoices, contracts, logs, auditLogs } = createSystemFakeDb();
    const tenant = {
      id: "t-1",
      name: "Dara",
      nameKm: null,
      language: "en",
      preferredChannel: "email" as const,
      email: "dara@example.com",
      phone: null,
      telegramChatId: null,
    };

    // Unpaid invoice due in 7 days (reminder)
    invoices.set("inv-due", {
      id: "inv-due",
      number: "INV-1",
      status: "issued",
      currency: "USD",
      totalMinor: 10000n,
      dueDate: new Date("2027-01-06T00:00:00Z"),
      contractId: "c-1",
      paidMinor: 0n,
      tenant,
      roomId: "r-1",
      roomUnit: "101",
      propertyId: "prop-1",
    });

    // Paid invoice due in 7 days (must be skipped)
    invoices.set("inv-paid", {
      id: "inv-paid",
      number: "INV-2",
      status: "issued",
      currency: "USD",
      totalMinor: 10000n,
      dueDate: new Date("2027-01-06T00:00:00Z"),
      contractId: "c-2",
      paidMinor: 10000n,
      tenant,
      roomId: "r-2",
      roomUnit: "102",
      propertyId: "prop-1",
    });

    // Unpaid invoice overdue by 1 day (overdue notice)
    invoices.set("inv-over", {
      id: "inv-over",
      number: "INV-3",
      status: "issued",
      currency: "USD",
      totalMinor: 6000n,
      dueDate: new Date("2026-12-29T00:00:00Z"),
      contractId: "c-3",
      paidMinor: 0n,
      tenant,
      roomId: "r-3",
      roomUnit: "103",
      propertyId: "prop-1",
    });

    // Contract ending in 30 days
    contracts.push({
      id: "c-end",
      status: "active",
      endDate: new Date("2027-01-29T00:00:00Z"),
      roomId: "r-1",
      roomUnit: "101",
      propertyId: "prop-1",
      tenant,
    });

    const now = new Date("2026-12-30T01:00:00Z"); // 08:00 Asia/Phnom_Penh
    const first = await runDailyNotifications(db, now);
    expect(first).toEqual({
      date: "2026-12-30",
      remindersCreated: 1,
      overdueCreated: 1,
      contractEndingCreated: 1,
    });
    expect(logs.size).toBe(3);

    // Running twice on the same day creates zero duplicates.
    const second = await runDailyNotifications(db, now);
    expect(second).toEqual({
      date: "2026-12-30",
      remindersCreated: 0,
      overdueCreated: 0,
      contractEndingCreated: 0,
    });
    expect(logs.size).toBe(3);
    expect(auditLogs).toMatchObject([
      {
        action: "notification.schedule",
        userId: null,
        userName: "System",
        propertyId: "prop-1",
        recordId: "log-1",
        messageValues: { count: 3 },
      },
    ]);
  });

  afterEach(() => vi.unstubAllEnvs());
  it("records only successful manual claims, grouped and scoped by property", async () => {
    vi.stubEnv("SMTP_HOST", "example.test");
    vi.stubEnv("SMTP_FROM", "test@example.test");
    const { db, logs, auditLogs } = createSystemFakeDb();
    for (const [id, propertyId] of [
      ["a", "p1"],
      ["b", "p1"],
      ["c", "p1"],
      ["d", "p2"],
      ["e", "other"],
    ]) {
      logs.set(id, {
        id,
        propertyId,
        status: id === "a" ? "sent" : "failed",
        contact: "private@example.test",
        type: "invoice_issued",
      });
    }
    const send = () =>
      sendAgainNotification(db, "mgr", ["p1"], "a", {
        channel: "email",
        confirmAlreadySent: true,
      });
    const attempts = await Promise.all([send(), send()]);
    expect(attempts.filter((x) => x.ok)).toHaveLength(1);
    const retry = () =>
      retryFailedNotifications(db, "mgr", ["p1", "p2"], { page: 1 });
    expect((await retry()).queued).toBe(3);
    expect((await retry()).queued).toBe(0);
    expect(auditLogs).toMatchObject([
      {
        action: "notification.send_again",
        userId: "mgr",
        propertyId: "p1",
        recordId: "a",
        messageValues: { count: 1 },
      },
      {
        action: "notification.retry_failed",
        userId: "mgr",
        propertyId: "p1",
        recordId: "b",
        messageValues: { count: 2 },
      },
      {
        action: "notification.retry_failed",
        userId: "mgr",
        propertyId: "p2",
        recordId: "d",
        messageValues: { count: 1 },
      },
    ]);
    expect(JSON.stringify(auditLogs)).not.toContain("@");
    expect(logs.get("e")?.status).toBe("failed");
  });

  it("blocks send again on paid invoices, requires confirm for sent, and denies staff", async () => {
    const { db, invoices, logs } = createSystemFakeDb();
    invoices.set("inv-paid", {
      id: "inv-paid",
      number: "INV-PAID",
      status: "paid",
      currency: "USD",
      totalMinor: 5000n,
      dueDate: new Date("2026-12-01T00:00:00Z"),
      contractId: "c-1",
      paidMinor: 5000n,
      tenant: {
        id: "t-1",
        name: "Dara",
        nameKm: null,
        language: "en",
        preferredChannel: "email",
        email: "dara@example.com",
        phone: null,
        telegramChatId: null,
      },
      roomId: "r-1",
      roomUnit: "101",
      propertyId: "prop-1",
    });

    logs.set("log-paid", {
      id: "log-paid",
      propertyId: "prop-1",
      type: "overdue_notice",
      status: "failed",
      channel: "email",
      contact: "dara@example.com",
      relatedType: "invoice",
      relatedId: "inv-paid",
    });

    logs.set("log-sent", {
      id: "log-sent",
      propertyId: "prop-1",
      type: "invoice_issued",
      status: "sent",
      channel: "email",
      contact: "dara@example.com",
      relatedType: "invoice",
      relatedId: "inv-paid",
    });

    // Staff has empty sendPropertyIds -> FORBIDDEN
    await expect(
      sendAgainNotification(db, "staff-1", [], "log-paid", {
        channel: "email",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      retryFailedNotifications(db, "staff-1", [], { page: 1 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Cross-property -> NOT_FOUND
    await expect(
      sendAgainNotification(db, "mgr-2", ["prop-2"], "log-paid", {
        channel: "email",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Paid invoice reminder/overdue -> blocked
    const paidRes = await sendAgainNotification(
      db,
      "mgr-1",
      ["prop-1"],
      "log-paid",
      { channel: "email" },
    );
    expect(paidRes).toEqual({ ok: false, reason: "already_paid" });

    // Already Sent without confirm -> confirm_required
    const confirmRes = await sendAgainNotification(
      db,
      "mgr-1",
      ["prop-1"],
      "log-sent",
      { channel: "email" },
    );
    expect(confirmRes).toEqual({ ok: false, reason: "confirm_required" });
  });
});
