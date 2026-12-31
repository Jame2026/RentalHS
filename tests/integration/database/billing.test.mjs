import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import { calculateContract } from "../../../src/backend/modules/billing/billing.calculator.ts";
import { loadContracts } from "../../../src/backend/modules/billing/billing.repository.ts";
import {
  applyPenalty,
  generateInvoices,
} from "../../../src/backend/modules/billing/billing.generator.ts";

const day = (value) => new Date(value + "T00:00:00Z");
const period = "2026-11";
const policy = { proration: "full", applyAdvance: false, dueDays: 7 };
const context = {
  period,
  exchangeRate: { rate: "4000", date: "2026-01-01" },
  policy,
};
const request = (extra = {}) => ({
  actorId: "default-owner",
  propertyIds: ["default"],
  today: "2026-12-01",
  context,
  ...extra,
});

// A lease with the reference meters, rates and fee from docs/TESTING.md.
async function lease(db, unit, propertyFloor = "default-floor", water = true) {
  const room = await db.room.create({
    data: { unit, rent: 120, floorId: propertyFloor },
  });
  const contract = await db.contract.create({
    data: {
      roomId: room.id,
      status: "active",
      startDate: day("2026-01-01"),
      rent: "120.00",
      tenants: {
        create: {
          isPrimary: true,
          tenant: { create: { name: "Tenant " + unit } },
        },
      },
      fees: { create: { description: "Internet", amountMinor: 500n } },
    },
  });
  const readings = [
    ["electricity", "1200", "1350"],
    ["water", "100", water ? "112" : null],
  ];
  for (const [utility, previous, current] of readings) {
    await db.meter.create({
      data: {
        roomId: room.id,
        serial: unit + "-" + utility,
        utility,
        readings: {
          create: [
            { readingDate: day("2026-10-31"), value: previous },
            ...(current
              ? [{ readingDate: day("2026-11-30"), value: current }]
              : []),
          ],
        },
      },
    });
  }
  return contract.id;
}

async function verify(db) {
  for (const [utility, unitPrice] of [
    ["electricity", "1000"],
    ["water", "2000"],
  ])
    await db.utilityRate.create({
      data: {
        propertyId: "default",
        utility,
        unitPrice,
        currency: "KHR",
        effectiveFrom: day("2026-01-01"),
      },
    });
  await db.exchangeRate.create({
    data: {
      base: "USD",
      quote: "KHR",
      rate: "4000",
      effectiveDate: day("2026-01-01"),
    },
  });
  const ready = await lease(db, "A-101");
  const missing = await lease(db, "A-102", "default-floor", false);
  const moved = await lease(db, "A-103");
  const failing = await lease(db, "A-104");
  const advance = await lease(db, "A-105");
  await db.property.create({
    data: {
      id: "other",
      name: "Other",
      ownerId: "default-owner",
      organizationId: "org-default-owner",
      floors: { create: { id: "other-floor", number: 1 } },
    },
  });
  const outside = await lease(db, "B-201", "other-floor");

  // The repository only sees the caller's properties.
  const rows = await loadContracts(db, ["default"], period);
  assert.equal(rows.length, 5);
  assert.ok(!rows.some((row) => row.id === outside));
  const reference = rows.find((row) => row.id === ready);
  const calc = calculateContract(reference, context);
  assert.equal(calc.totalMinor, 16850n);
  assert.equal(
    calculateContract(
      rows.find((r) => r.id === missing),
      context,
    ).status,
    "missingReadings",
  );

  // Long history and extra readings during the month leave usage unchanged:
  // it runs from the last reading before the month to the newest one in it.
  const electricity = reference.electricity.meters[0];
  const long = await db.meter.findUniqueOrThrow({
    where: { id: electricity.meterId },
    select: { roomId: true },
  });
  const history = await db.meter.create({
    data: {
      roomId: long.roomId,
      serial: "HISTORY",
      utility: "electricity",
      readings: {
        create: [
          ...Array.from({ length: 60 }, (_, i) => ({
            readingDate: new Date(day("2026-10-20").getTime() - i * 864e5),
            value: 500 - i,
          })),
          { readingDate: day("2026-11-10"), value: 520 },
          { readingDate: day("2026-11-25"), value: 545 },
          { readingDate: day("2026-12-05"), value: 900 },
        ],
      },
    },
  });
  const [loaded] = await loadContracts(db, ["default"], period, [ready]);
  const { previous, current } = loaded.electricity.meters.find(
    (meter) => meter.meterId === history.id,
  );
  assert.deepEqual([previous, current], ["500", "545"]);
  await db.meterReading.deleteMany({ where: { meterId: history.id } });
  await db.meter.delete({ where: { id: history.id } });

  // Two concurrent runs for the same contract create one invoice.
  const runs = await Promise.all([
    generateInvoices(db, request(), [
      { id: ready, expectedTotalMinor: 16850n },
    ]),
    generateInvoices(db, request(), [
      { id: ready, expectedTotalMinor: 16850n },
    ]),
  ]);
  assert.deepEqual(
    runs
      .flat()
      .map((r) => r.outcome)
      .sort(),
    ["alreadyBilled", "generated"],
  );
  const invoices = await db.invoice.findMany({
    where: { contractId: ready },
    include: { items: true },
  });
  assert.equal(invoices.length, 1);
  const [invoice] = invoices;
  assert.equal(invoice.totalMinor, 16850n);
  assert.equal(invoice.status, "issued");
  assert.equal(invoice.exchangeRate.toString(), "4000");
  assert.deepEqual(invoice.items.map((i) => [i.kind, i.amountMinor]).sort(), [
    ["electricity", 3750n],
    ["fee", 500n],
    ["rent", 12000n],
    ["water", 600n],
  ]);
  assert.equal(invoice.dueDate.toISOString().slice(0, 10), "2026-12-08");
  assert.match(invoice.number, /^INV-202611-\d{5}$/);

  // The database rejects a second regular invoice for the period directly.
  await assert.rejects(
    db.invoice.create({
      data: {
        contractId: ready,
        number: "DUP",
        period: day("2026-11-01"),
        issueDate: day("2026-12-01"),
        dueDate: day("2026-12-08"),
        totalMinor: 1n,
      },
    }),
    { code: "P2002" },
  );
  await assert.rejects(
    db.$executeRaw`INSERT INTO meter_readings (id, meter_id, reading_date, value) SELECT 'neg', id, '2026-12-31', -1 FROM meters LIMIT 1`,
  );

  // Missing readings, moved amounts and other properties are skipped.
  const mixed = await generateInvoices(db, request(), [
    { id: missing, expectedTotalMinor: 0n },
    { id: moved, expectedTotalMinor: 1n },
    { id: outside, expectedTotalMinor: 16850n },
  ]);
  assert.deepEqual(
    mixed.map((r) => r.outcome),
    ["missingReadings", "changed", "failed"],
  );

  // A failure after the invoice insert rolls back the whole invoice.
  const failed = await generateInvoices(
    db,
    request({ actorId: "no-such-user" }),
    [{ id: failing, expectedTotalMinor: 16850n }],
  );
  assert.equal(failed[0].outcome, "failed");
  assert.equal(await db.invoice.count({ where: { contractId: failing } }), 0);
  assert.equal(
    await db.invoiceItem.count({ where: { invoice: { contractId: failing } } }),
    0,
  );

  // Advance payments apply only when the policy allows it.
  const tenant = await db.contractTenant.findFirstOrThrow({
    where: { contractId: advance },
  });
  await db.payment.create({
    data: {
      tenantId: tenant.tenantId,
      amount: "50.00",
      status: "paid",
      paidAt: day("2026-11-20"),
      reference: "adv-1",
      allocations: {
        create: {
          useType: "advance_payment",
          amount: "50.00",
        },
      },
    },
  });
  const withAdvance = await generateInvoices(
    db,
    request({
      context: { ...context, policy: { ...policy, applyAdvance: true } },
    }),
    [{ id: advance, expectedTotalMinor: 16850n }],
  );
  assert.equal(withAdvance[0].outcome, "generated");
  const allocations = await db.paymentAllocation.findMany({
    where: { invoiceId: withAdvance[0].invoice.id },
  });
  assert.deepEqual(
    allocations.map((a) => a.amount.toString()),
    ["50"],
  );

  // A penalty applies once per invoice and month.
  const rule = {
    method: "fixed",
    amount: 500,
    currency: "USD",
    graceDays: 0,
    approvedAt: "2026-12-01",
  };
  assert.equal(
    await applyPenalty(
      db,
      "default-owner",
      invoice.id,
      500n,
      "penalty:2026-12",
      rule,
      "USD",
    ),
    true,
  );
  assert.equal(
    await applyPenalty(
      db,
      "default-owner",
      invoice.id,
      500n,
      "penalty:2026-12",
      rule,
      "USD",
    ),
    false,
  );
  const penalized = await db.invoice.findUniqueOrThrow({
    where: { id: invoice.id },
  });
  assert.equal(penalized.totalMinor, 17350n);
  assert.equal(
    await db.auditLog.count({ where: { action: "invoice.penalty" } }),
    1,
  );
  assert.equal(
    await db.auditLog.count({ where: { action: "invoice.create" } }),
    2,
  );
}

test("billing generation is idempotent, scoped and transactional", async () => {
  await withTestDatabase(verify, async () => {});
});
