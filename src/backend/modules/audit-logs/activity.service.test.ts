import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { requestContext, setClientAddress } from "../../server/request-context";
import { logActivity, logAuthActivity } from "./activity.service";

const actor = { actorId: "staff-id", organizationId: "org" };
const edit = { ...actor, action: "tenant.update", recordId: "tenant-id" } as const;

// No connection: capture the actual Prisma write, including all JSON columns.
function fixture() {
  const rows: Prisma.ActivityLogCreateInput[] = [];
  const create = vi.fn(async ({ data }: { data: Prisma.ActivityLogCreateInput }) => {
    rows.push(data);
  });
  const findUniqueOrThrow = vi.fn(async () => ({
    name: "Staff Name",
    roles: [],
    organizations: [{ organizationId: "org", role: "member" }],
    memberships: [{ role: { code: "staff" } }],
  }));
  const lock = vi.fn(async () => [{ id: "staff-id" }]);
  const count = vi.fn(async () => rows.length);
  const tx = {
    user: { findUniqueOrThrow },
    property: { findUniqueOrThrow: vi.fn(async () => ({ organizationId: "org" })) },
    activityLog: { create, count },
    $queryRaw: lock,
  } as unknown as Prisma.TransactionClient;
  const db = {
    $transaction: vi.fn((run: (tx: Prisma.TransactionClient) => Promise<void>) => run(tx)),
  } as unknown as PrismaClient;
  return { tx, db, rows, create, findUniqueOrThrow, lock, count };
}

describe("transactional activity", () => {
  it("uses the scoped DB actor and trusted address, never caller overrides or raw headers", async () => {
    const { tx, rows, findUniqueOrThrow } = fixture();
    const request = new Request("https://example.test", { headers: {
      "x-forwarded-for": "192.0.2.50", "user-agent": "Chrome/120 secret-cookie",
    } });
    setClientAddress(request, "::ffff:192.0.2.1");
    const event = { ...edit, propertyId: "prop", before: { language: "km" }, after: { language: "en" },
      userName: "forged", userRole: "owner", isImportant: true, ipAddress: "forged", messageKey: "forged" };
    await requestContext.run(request, () => logActivity(tx, event));
    expect(findUniqueOrThrow).toHaveBeenCalledWith(expect.objectContaining({ where: { id: actor.actorId },
      select: expect.objectContaining({ memberships: expect.objectContaining({ where: { propertyId: "prop" } }) }) }));
    expect(rows[0]).toMatchObject({ userId: actor.actorId, userRole: "staff", userName: "Staff Name",
      propertyId: "prop", organizationId: "org", ipAddress: "192.0.2.1", userAgent: "Chrome",
      isImportant: false, messageKey: edit.action, recordType: "tenant", recordId: edit.recordId });
    expect(JSON.stringify(rows)).not.toMatch(/forged|secret-cookie|192\.0\.2\.50/);
    await expect(logActivity(tx, { ...event, organizationId: "other" })).rejects.toThrow();
    expect(rows).toHaveLength(1);
  });

  it("only retains approved values, masks identifiers, and never serializes secrets or bodies", async () => {
    const { tx, rows } = fixture();
    await logActivity(tx, { ...edit,
      messageValues: { tenantNumber: "T-001", amountMinor: 1500n, currency: "USD", email: "private", token: "private", room: { body: "private" }, count: "private" },
      before: { phone: "012 345 678", language: "en", name: "private", gender: "female" },
      after: { phone: "099 888 777", language: "km", name: "private2", gender: "female", amount: "private", unknownField: { raw: "private" },
        passwordHash: "private", accessToken: "private", storageKey: "private", sessionId: "private", body: "private", emailBody: "private" },
    });
    expect(rows[0].messageValues).toEqual({ tenantNumber: "T-001", amountMinor: "1500", currency: "USD" });
    expect(rows[0].changes).toEqual({ phone: { before: "***5678", after: "***8777" }, language: { before: "en", after: "km" },
      name: { changed: true }, amount: { changed: true }, unknownField: { changed: true } });
    await logActivity(tx, { ...edit, action: "property.update", before: { accountNumber: "123456789" }, after: { accountNumber: "111156789" } });
    await logActivity(tx, { ...edit, action: "occupant.update", before: { idNumber: "AB123456" }, after: { idNumber: "123" } });
    expect(rows[1].changes).toEqual({ accountNumber: { before: "***6789", after: "***6789" } });
    expect(rows[2].changes).toEqual({ idNumber: { before: "***3456", after: "***" } });
    expect(JSON.stringify(rows)).not.toMatch(/private|012|099|123456|111156|passwordHash|Token|storageKey|sessionId|body/i);
  });

  it("skips no-op edits including timestamp churn and equal structured values", async () => {
    const { tx, rows } = fixture();
    await logActivity(tx, { ...edit, before: { updatedAt: new Date(0), nested: { a: 1 }, passwordHash: "a" }, after: { updatedAt: new Date(1), nested: { a: 1 }, passwordHash: "b" } });
    await logActivity(tx, { ...edit, action: "room.update", before: { rent: new Prisma.Decimal("3.00") }, after: { rent: new Prisma.Decimal("3") } });
    expect(rows).toHaveLength(0);
  });

  it.each(["payment.void", "invoice.void", "deposit.voided", "deposit.forfeited", "user.role.change"] as const)("requires a nonblank reason for %s", async (action) => {
    const { tx, rows } = fixture();
    const event = { ...edit, action };
    await expect(logActivity(tx, { ...event, reason: "  " })).rejects.toThrow("INVALID_INPUT");
    await logActivity(tx, { ...event, reason: "  correction  " });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reason: "correction", isImportant: true });
  });

  it("stores only exact reason codes, redacting mandatory text and dropping optional text", async () => {
    const { tx, rows } = fixture();
    const event = { ...edit, action: "payment.void" };
    await logActivity(tx, { ...event, reason: " duplicate " });
    await logActivity(tx, { ...event, reason: "correction: private@example.test" });
    await logActivity(tx, { ...edit, action: "user.update", before: { role: "staff" }, after: { role: "manager" }, reason: "private access token" });
    await logActivity(tx, { ...edit, action: "tenant.create", reason: "private phone" });
    expect(rows.map(row => row.reason)).toEqual(["duplicate", "redacted", "redacted", null]);
    expect(JSON.stringify(rows)).not.toContain("private");
  });

  it.each(["payment.void", "invoice.void", "deposit.voided", "ledger.reverse", "deposit.reverse", "payment.reversal"])("requires a target for %s", async (action) => {
    const { tx, rows } = fixture();
    const event = { ...actor, action, reason: "correction" };
    for (const recordId of [undefined, null, "  "]) {
      await expect(logActivity(tx, { ...event, recordId })).rejects.toThrow("INVALID_INPUT");
    }
    await logActivity(tx, { ...event, recordId: "target" });
    expect(rows).toMatchObject([{ recordId: "target", isImportant: true }]);
  });

  it("derives importance from actions and actual changed fields", async () => {
    const { tx, rows } = fixture();
    for (const action of ["deposit.refunded", "user.create", "user.deactivate", "exchange_rate.update", "utility_rate.update", "fee.update", "ledger.export"] as const) {
      await logActivity(tx, { ...edit, action, before: { amount: 2 }, after: { amount: 3 } });
    }
    await logActivity(tx, { ...edit, action: "property.update", before: { wifiFee: 1 }, after: { wifiFee: 2 } });
    await expect(logActivity(tx, { ...edit, action: "user.update", before: { role: "staff" }, after: { role: "manager" } })).rejects.toThrow("INVALID_INPUT");
    expect(rows).toHaveLength(8);
    expect(rows.every(row => row.isImportant)).toBe(true);
    expect(rows.at(-1)?.changes).toEqual({ wifiFee: { before: 1, after: 2 } });
  });

  it("distinguishes System and propagates business write failures", async () => {
    const { tx, rows, create, findUniqueOrThrow } = fixture();
    const event = { ...edit, actorId: null, action: "invoice.create" } as const;
    await logActivity(tx, event);
    expect(rows[0]).toMatchObject({ userName: "System", userId: null, userRole: null });
    expect(findUniqueOrThrow).not.toHaveBeenCalled();
    create.mockRejectedValueOnce(new Error("failed"));
    await expect(logActivity(tx, event)).rejects.toThrow("failed");
  });
});

describe("best-effort authentication activity", () => {
  const failed = { action: "auth.sign_in.failed", matchedUserId: actor.actorId } as const;
  it("locks before counting this account's failures in the last ten minutes", async () => {
    const { db, rows, lock, count, create } = fixture();
    for (let i = 0; i < 4; i++) await logAuthActivity(db, failed);
    expect(rows.map(row => row.isImportant)).toEqual([false, false, true, true]);
    expect(lock).toHaveBeenCalledTimes(4);
    expect(lock.mock.invocationCallOrder[0]).toBeLessThan(count.mock.invocationCallOrder[0]);
    expect(count.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
    const now = rows[0].createdAt as Date;
    expect(count).toHaveBeenNthCalledWith(1, { where: { userId: actor.actorId, action: failed.action,
      createdAt: { gte: new Date(now.getTime() - 600_000), lte: now } } });
    expect(rows[0]).toMatchObject({ userId: actor.actorId, organizationId: "org", userName: "Staff Name" });
  });

  it("never stores attempted identifiers or groups unknown accounts; failures do not break auth", async () => {
    const { db, rows, lock, count, create, findUniqueOrThrow } = fixture();
    const unknown = { ...failed, matchedUserId: null, email: "typed", messageValues: { tenantNumber: "typed" }, reason: "typed", organizationId: "typed" };
    await logAuthActivity(db, unknown);
    expect(rows[0]).toMatchObject({ userId: null, userName: null, organizationId: null, isImportant: false, messageValues: {} });
    expect(JSON.stringify(rows)).not.toContain("typed");
    for (const fn of [lock, count, findUniqueOrThrow]) expect(fn).not.toHaveBeenCalled();
    create.mockRejectedValueOnce(new Error("failed"));
    await expect(logAuthActivity(db, failed)).resolves.toBeUndefined();
  });
});
