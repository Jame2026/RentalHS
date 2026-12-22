import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import { generateInvoices } from "../../../src/backend/modules/billing/billing.generator.ts";
import {
  postDeposit,
  postInvoice,
  postReversal,
} from "../../../src/backend/modules/tenant-ledger/tenant-ledger.posting.ts";
import {
  findTenant,
  ledgerCurrencies,
  ledgerPage,
  ledgerRows,
  ledgerTotals,
  outstandingInvoices,
  reconcile,
  recordPayment,
} from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";
import { runningBalances } from "../../../src/backend/modules/tenant-ledger/tenant-ledger.calculator.ts";

const day = (value) => new Date(value + "T00:00:00Z");
const owner = "default-owner";
const scope = (tenantId, propertyIds = ["default"]) => ({
  tenantId,
  propertyIds,
});
let keys = 0;
const key = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;
const pay = (tenantId, amount, extra = {}) => ({
  tenantId,
  amount,
  currency: "USD",
  method: "khqr",
  date: "2026-12-05",
  requestKey: key(),
  ...extra,
});

async function lease(db, unit, floorId = "default-floor") {
  const room = await db.room.create({ data: { unit, rent: 120, floorId } });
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
    include: { tenants: true },
  });
  for (const [utility, previous, current] of [
    ["electricity", "1200", "1350"],
    ["water", "100", "112"],
  ])
    await db.meter.create({
      data: {
        roomId: room.id,
        serial: unit + "-" + utility,
        utility,
        readings: {
          create: [
            { readingDate: day("2026-10-31"), value: previous },
            { readingDate: day("2026-11-30"), value: current },
          ],
        },
      },
    });
  return { contractId: contract.id, tenantId: contract.tenants[0].tenantId };
}

async function bill(db, contractId) {
  const [result] = await generateInvoices(
    db,
    {
      actorId: owner,
      propertyIds: ["default"],
      today: "2026-12-01",
      context: {
        period: "2026-11",
        exchangeRate: { rate: "4000", date: "2026-01-01" },
        policy: { proration: "full", applyAdvance: false, dueDays: 7 },
      },
    },
    [{ id: contractId, expectedTotalMinor: 16850n }],
  );
  assert.equal(result.outcome, "generated");
  return result.invoice.id;
}

async function totalsOf(db, tenantId, filter = {}, currency = "USD") {
  return ledgerTotals(db, scope(tenantId), currency, filter);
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

  // Invoice generation posts one debit per item, in the same transaction.
  const a = await lease(db, "A-101");
  const invoiceId = await bill(db, a.contractId);
  let entries = await db.tenantLedgerEntry.findMany({ where: { invoiceId } });
  assert.deepEqual(entries.map((e) => [e.type, e.debitMinor]).sort(), [
    ["electricity", 3750n],
    ["fee", 500n],
    ["rent", 12000n],
    ["water", 600n],
  ]);
  assert.equal((await totalsOf(db, a.tenantId)).debit, 16850n);
  const electricity = entries.find((e) => e.type === "electricity");
  assert.deepEqual(
    {
      previous: electricity.details.previous,
      current: electricity.details.current,
    },
    { previous: "1200", current: "1350" },
  );

  // Posting the same invoice again adds nothing.
  assert.equal(await postInvoice(db, invoiceId, owner), 0);
  assert.equal(await db.tenantLedgerEntry.count({ where: { invoiceId } }), 4);
  assert.deepEqual(await reconcile(db, scope(a.tenantId)), []);

  // Partial payment, then an overpayment: the excess becomes advance credit.
  const first = await recordPayment(
    db,
    owner,
    ["default"],
    pay(a.tenantId, "100"),
  );
  assert.deepEqual([first.appliedMinor, first.advanceMinor], ["10000", "0"]);
  assert.match(first.number, /^PAY-2026-\d{6}$/);
  assert.match(first.receipt, /^REC-2026-\d{6}$/);
  assert.equal(
    (await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } })).status,
    "issued",
  );
  assert.equal(
    (await outstandingInvoices(db, scope(a.tenantId)))[0].dueMinor,
    "6850",
  );
  const repeatInput = pay(a.tenantId, "100");
  const second = await recordPayment(db, owner, ["default"], repeatInput);
  assert.deepEqual(
    [second.appliedMinor, second.advanceMinor],
    ["6850", "3150"],
  );
  assert.equal(
    (await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } })).status,
    "paid",
  );
  let sum = await totalsOf(db, a.tenantId);
  assert.equal(sum.debit - sum.credit, -3150n);

  // A resubmitted form returns the first payment and posts nothing new.
  const before = await db.tenantLedgerEntry.count();
  const replay = await recordPayment(db, owner, ["default"], repeatInput);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.paymentId, second.paymentId);
  assert.equal(await db.tenantLedgerEntry.count(), before);
  assert.equal(await db.payment.count({ where: { tenantId: a.tenantId } }), 2);
  assert.equal(
    await db.auditLog.count({ where: { action: "payment.record" } }),
    2,
  );
  assert.deepEqual(await reconcile(db, scope(a.tenantId)), []);

  // Concurrent payments never allocate more than the invoice owes.
  const b = await lease(db, "A-102");
  const invoiceB = await bill(db, b.contractId);
  const both = await Promise.all([
    recordPayment(db, owner, ["default"], pay(b.tenantId, "100")),
    recordPayment(db, owner, ["default"], pay(b.tenantId, "100")),
  ]);
  const allocated = await db.paymentAllocation.aggregate({
    where: { invoiceId: invoiceB },
    _sum: { amount: true },
  });
  assert.equal(allocated._sum.amount.toString(), "168.5");
  assert.equal(
    both.reduce((total, r) => total + BigInt(r.advanceMinor), 0n),
    3150n,
  );

  // Deposits: required and received net to zero; the held amount is separate.
  const deposit = await db.deposit.create({
    data: { contractId: a.contractId, amount: "120.00" },
  });
  await postDeposit(
    db,
    deposit.id,
    { kind: "required", date: "2026-12-01" },
    owner,
  );
  await postDeposit(
    db,
    deposit.id,
    { kind: "received", date: "2026-12-01" },
    owner,
  );
  await postDeposit(
    db,
    deposit.id,
    { kind: "received", date: "2026-12-01" },
    owner,
  );
  sum = await totalsOf(db, a.tenantId);
  assert.equal(sum.debit - sum.credit, -3150n);
  assert.equal(sum.depositHeld, 12000n);
  await postDeposit(
    db,
    deposit.id,
    {
      kind: "release",
      date: "2026-12-20",
      amountMinor: 12000n,
      key: "move-out",
    },
    owner,
  );
  await postDeposit(
    db,
    deposit.id,
    {
      kind: "refund",
      date: "2026-12-20",
      amountMinor: 12000n,
      key: "move-out",
    },
    owner,
  );
  sum = await totalsOf(db, a.tenantId);
  assert.equal(sum.depositHeld, 0n);
  assert.equal(sum.debit - sum.credit, -3150n);
  assert.equal(
    (await totalsOf(db, a.tenantId, { to: "2026-12-10" })).depositHeld,
    12000n,
  );

  // Date filters: the opening balance carries everything before "from".
  const december = await totalsOf(db, a.tenantId, {
    from: "2026-12-05",
    to: "2026-12-05",
  });
  assert.equal(december.opening, 16850n);
  assert.equal(december.credit, 20000n);
  assert.equal(december.count, 3);

  // Pages continue the running balance of the full list.
  const all = runningBalances(
    0n,
    await ledgerRows(db, scope(a.tenantId), "USD", {}),
  );
  for (const limit of [1, 3]) {
    for (let page = 1; (page - 1) * limit < all.length; page++) {
      const slice = await ledgerPage(
        db,
        scope(a.tenantId),
        "USD",
        {},
        page,
        limit,
      );
      const rows = runningBalances(slice.carried, slice.rows);
      rows.forEach((row, index) =>
        assert.equal(
          row.balanceMinor,
          all[(page - 1) * limit + index].balanceMinor,
        ),
      );
    }
  }
  // Same-day entries keep posting order.
  const sameDay = all.filter(
    (row) => row.transactionDate.getTime() === day("2026-12-01").getTime(),
  );
  assert.deepEqual(
    sameDay.map((row) => row.postingSequence),
    [...sameDay.map((row) => row.postingSequence)].sort((x, y) =>
      x < y ? -1 : 1,
    ),
  );

  // Corrections are linked reversals; an entry reverses only once.
  const paymentEntry = await db.tenantLedgerEntry.findFirstOrThrow({
    where: { paymentId: first.paymentId, type: "payment" },
  });
  assert.equal(
    await postReversal(db, paymentEntry.id, "2026-12-21", "Bounced", owner),
    1,
  );
  assert.equal(
    await postReversal(db, paymentEntry.id, "2026-12-21", "Again", owner),
    0,
  );
  const reversal = await db.tenantLedgerEntry.findFirstOrThrow({
    where: { reversalOfId: paymentEntry.id },
  });
  assert.equal(reversal.type, "payment_reversal");
  assert.equal(reversal.debitMinor, 10000n);
  await assert.rejects(
    postReversal(db, reversal.id, "2026-12-22", "No", owner),
  );
  sum = await totalsOf(db, a.tenantId);
  assert.equal(sum.debit - sum.credit, 6850n);

  // Posted entries cannot be edited, deleted or truncated.
  await assert.rejects(
    db.tenantLedgerEntry.update({
      where: { id: paymentEntry.id },
      data: { creditMinor: 1n },
    }),
  );
  await assert.rejects(
    db.tenantLedgerEntry.delete({ where: { id: paymentEntry.id } }),
  );
  await assert.rejects(db.$executeRaw`TRUNCATE tenant_ledger_entries`);
  // Exactly one side carries a positive amount.
  await assert.rejects(
    db.$executeRaw`INSERT INTO tenant_ledger_entries (id, property_id, tenant_id, transaction_type, transaction_date, description, currency, debit_minor, credit_minor, source_type, source_id, idempotency_key)
      VALUES ('bad', 'default', ${a.tenantId}, 'rent', '2026-12-01', 'x', 'USD', 100, 100, 'test', 'x', 'bad')`,
  );
  await assert.rejects(
    db.$executeRaw`INSERT INTO tenant_ledger_entries (id, property_id, tenant_id, transaction_type, transaction_date, description, currency, debit_minor, credit_minor, source_type, source_id, idempotency_key)
      VALUES ('neg', 'default', ${a.tenantId}, 'rent', '2026-12-01', 'x', 'USD', -5, 0, 'test', 'x', 'neg')`,
  );

  // KHR stays apart from USD.
  const usdBefore = await totalsOf(db, a.tenantId);
  await recordPayment(
    db,
    owner,
    ["default"],
    pay(a.tenantId, "40000", { currency: "KHR", method: "cash" }),
  );
  assert.deepEqual(await totalsOf(db, a.tenantId), usdBefore);
  assert.equal((await totalsOf(db, a.tenantId, {}, "KHR")).credit, 40000n);
  assert.deepEqual((await ledgerCurrencies(db, scope(a.tenantId))).sort(), [
    "KHR",
    "USD",
  ]);

  // Another property's tenant is invisible and cannot be paid.
  await db.property.create({
    data: {
      id: "other",
      name: "Other",
      ownerId: owner,
      organizationId: "org-" + owner,
      floors: { create: { id: "other-floor", number: 1 } },
    },
  });
  const outside = await lease(db, "B-201", "other-floor");
  assert.equal(await findTenant(db, scope(outside.tenantId)), null);
  assert.ok(await findTenant(db, scope(a.tenantId)));
  assert.equal(
    await recordPayment(db, owner, ["default"], pay(outside.tenantId, "10")),
    null,
  );
  assert.equal(
    await db.payment.count({ where: { tenantId: outside.tenantId } }),
    0,
  );
  assert.equal(
    (await ledgerTotals(db, scope(a.tenantId, ["other"]), "USD", {})).count,
    0,
  );
}

test("tenant ledger posts once, balances correctly and stays scoped", async () => {
  await withTestDatabase(verify, async () => {});
});
