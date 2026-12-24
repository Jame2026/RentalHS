import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import {
  loadNumbers,
  nextNumber,
  saveNumbers,
} from "../../../src/backend/modules/document-numbers/document-number.repository.ts";
import { recordPayment } from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";
import { settleContractDeposit } from "../../../src/backend/modules/contracts/contract.settlement.ts";
import { numberPreview } from "../../../src/shared/schemas/document-number.schema.ts";

const day = (value) => new Date(value + "T00:00:00Z");

async function business(db, name) {
  const user = await db.user.create({ data: { email: name + "@example.com" } });
  const organization = await db.organization.create({
    data: { name, members: { create: { userId: user.id, role: "owner" } } },
  });
  const property = await db.property.create({
    data: {
      name,
      ownerId: user.id,
      organizationId: organization.id,
      floors: { create: { number: 1 } },
    },
    include: { floors: true },
  });
  let unit = 0;
  const room = () =>
    db.room.create({
      data: { floorId: property.floors[0].id, unit: name + ++unit, rent: 100 },
    });
  return {
    userId: user.id,
    organizationId: organization.id,
    propertyId: property.id,
    room,
    // Adds the contract first, as the room form does.
    rent: async (year = 2026) =>
      db.contract.create({
        data: {
          roomId: (await room()).id,
          startDate: day(year + "-01-01"),
          status: "active",
          rent: 100,
          tenants: {
            create: { isPrimary: true, tenant: { create: { name: "T" } } },
          },
        },
        include: { tenants: { include: { tenant: true } } },
      }),
  };
}

const keep = (rows, change = {}) =>
  rows.map((row) => ({ ...row, next: null, ...change[row.kind] }));
const last = (number) => Number(number.split("-").at(-1));

test("each organization numbers its own records", { timeout: 180000 }, () =>
  withTestDatabase(
    async (_db, url) => {
      const { PrismaClient } = await import("@prisma/client");
      const db = new PrismaClient({ datasourceUrl: url });
      try {
        await run(db);
      } finally {
        await db.$disconnect();
      }
    },
    async () => {},
  ),
);

async function run(db) {
  const a = await business(db, "a");
  const b = await business(db, "b");
  const year = new Date(Date.now() + 7 * 3600 * 1000).getUTCFullYear();

  // Both start at 1, and may hold the same numbers.
  const firstA = await a.rent();
  const firstB = await b.rent();
  for (const row of [firstA, firstB]) {
    assert.equal(row.number, "RC-2026-0001");
    const tenant = await db.tenant.findUniqueOrThrow({
      where: { id: row.tenants[0].tenantId },
    });
    assert.equal(tenant.number, `TN-${year}-0001`);
  }
  // The number goes on in a new year. A person without a room gets one too.
  assert.equal((await a.rent(2027)).number, "RC-2027-0002");
  const waiting = await db.tenant.create({
    data: { name: "W", propertyId: a.propertyId },
  });
  assert.equal(waiting.number, `TN-${year}-0003`);

  // One organization never holds a number twice.
  await assert.rejects(
    db.contract.update({
      where: { id: firstA.id },
      data: { number: "RC-2027-0002" },
    }),
    { code: "P2002" },
  );

  // Sessions adding records in either order get different numbers.
  const mixed = await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      if (index % 2) return (await a.rent()).number;
      const room = await a.room();
      return db.$transaction(
        async (tx) => {
          const { id } = await tx.tenant.create({
            data: { name: "P", propertyId: a.propertyId },
          });
          const row = await tx.contract.create({
            data: {
              roomId: room.id,
              startDate: day("2026-01-01"),
              rent: 1,
              tenants: { create: { tenantId: id, isPrimary: true } },
            },
          });
          return row.number;
        },
        { maxWait: 20000, timeout: 20000 },
      );
    }),
  );
  assert.deepEqual(
    mixed.map(last).sort((x, y) => x - y),
    Array.from({ length: 12 }, (_, index) => index + 3),
  );

  // A failed save does not use a number up.
  const take = (tx) => nextNumber(tx, "invoice", firstA.id, "202612");
  await assert.rejects(
    db.$transaction(async (tx) => {
      assert.equal((await take(tx)).number, "INV-202612-00001");
      throw new Error("undo");
    }),
  );
  const { number, organizationId } = await db.$transaction(take);
  assert.equal(number, "INV-202612-00001");
  assert.equal(organizationId, a.organizationId);

  // A change applies to later records of that organization only, and the
  // number matches the preview on the settings page.
  const before = await loadNumbers(db, a.organizationId);
  assert.equal(before.length, 5);
  const saved = await saveNumbers(
    db,
    a,
    keep(before, { contract: { prefix: "LEASE", digits: 6, next: 500 } }),
  );
  const contractRow = saved.find((row) => row.kind === "contract");
  assert.equal(
    (await a.rent()).number,
    numberPreview(contractRow, "2026-01-01"),
  );
  assert.equal(numberPreview(contractRow, "2026-01-01"), "LEASE-2026-000500");
  assert.equal((await b.rent()).number, "RC-2026-0002");
  const kept = await db.contract.findUniqueOrThrow({
    where: { id: firstA.id },
  });
  assert.equal(kept.number, "RC-2026-0001");

  // The next number never goes back, and a refused save changes nothing.
  await assert.rejects(
    saveNumbers(
      db,
      a,
      keep(saved, { tenant: { prefix: "X" }, contract: { next: 500 } }),
    ),
    { code: "CONFLICT" },
  );
  const after = await loadNumbers(db, a.organizationId);
  assert.deepEqual(
    after.map((row) => row.prefix),
    ["TN", "LEASE", "INV", "PAY", "REC"],
  );
  assert.equal(after[1].next, 501);

  // Settling a deposit must lock every invoice before it takes a number.
  // Here another session holds the second invoice, then takes a number too.
  const contract = await a.rent();
  for (const month of ["01", "02"])
    await db.invoice.create({
      data: {
        id: "deadlock-" + month,
        contractId: contract.id,
        number: "T-" + month,
        issueDate: day(`2026-${month}-01`),
        dueDate: day(`2026-${month}-08`),
        totalMinor: 1000n,
        status: "issued",
      },
    });
  await db.deposit.create({
    data: {
      contractId: contract.id,
      amount: "20.00",
      receivedAt: day("2026-01-01"),
    },
  });
  let settling;
  const other = await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = 'deadlock-02' FOR UPDATE`;
      settling = settleContractDeposit(
        db,
        { userId: a.userId, propertyIds: [a.propertyId] },
        contract.id,
        {
          mode: "custom",
          applied: "20.00",
          refunded: "0",
          forfeited: "0",
          reason: "",
          method: "cash",
          reference: "",
          date: "2026-03-10",
          requestKey: crypto.randomUUID(),
          expected: { applied: "2000", refunded: "0", forfeited: "0" },
        },
        "2026-03-10",
      );
      settling.catch(() => {});
      // Wait until the settlement is stopped by the lock above.
      for (let tries = 0; ; tries++) {
        const [{ waiting }] = await db.$queryRaw`
 SELECT count(*)::int AS waiting FROM pg_stat_activity
 WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        if (waiting) break;
        assert.ok(tries < 100, "the settlement never reached the lock");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return nextNumber(tx, "payment", contract.id, "2026");
    },
    { timeout: 10000 },
  );
  assert.equal(other.number, "PAY-2026-000001");
  await settling;
  const paid = await db.payment.findMany({
    where: { organizationId: a.organizationId },
    orderBy: { number: "asc" },
  });
  assert.deepEqual(
    paid.map((row) => row.number),
    ["PAY-2026-000002", "PAY-2026-000003"],
  );

  // Payments and receipts count apart.
  const received = await recordPayment(db, a.userId, [a.propertyId], {
    tenantId: contract.tenants[0].tenantId,
    amount: "5.00",
    currency: "USD",
    method: "cash",
    date: "2026-03-11",
    requestKey: crypto.randomUUID(),
  });
  assert.equal(received.number, "PAY-2026-000004");
  assert.equal(received.receipt, "REC-2026-000001");
}
