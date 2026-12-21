import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import {
  depositDetail,
  depositSummary,
  listDeposits,
  recordDeposit,
  reverseSettlement,
  settleDeposit,
} from "../../../src/backend/modules/deposits/deposit.repository.ts";
import { postInvoice } from "../../../src/backend/modules/tenant-ledger/tenant-ledger.posting.ts";
import {
  ledgerTotals,
  outstandingInvoices,
  reconcile,
} from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";

const day = (value) => new Date(value + "T00:00:00Z");
const actor = { userId: "default-owner", propertyIds: ["default"] };
const outsider = { userId: "default-owner", propertyIds: ["other"] };
const today = "2026-12-20";
const date = "2026-12-10";

let keys = 0;
const key = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;
const rejects = (promise, code) =>
  assert.rejects(promise, (error) => error.code === code, code);

async function contract(db, unit, currency = "USD") {
  const row = await db.contract.create({
    data: {
      startDate: day("2026-11-01"),
      status: "active",
      rent: currency === "USD" ? 120 : 400000,
      currency,
      room: { create: { unit, rent: 120, floorId: "default-floor" } },
      tenants: {
        create: { isPrimary: true, tenant: { create: { name: "T " + unit } } },
      },
    },
    include: { tenants: true },
  });
  return { id: row.id, tenantId: row.tenants[0].tenantId, unit };
}

async function invoice(db, { id }, totalMinor, currency = "USD") {
  const number = "INV-T-" + ++keys;
  const row = await db.invoice.create({
    data: {
      contractId: id,
      number,
      issueDate: day("2026-12-01"),
      dueDate: day("2026-12-08"),
      currency,
      totalMinor,
      status: "issued",
      items: {
        create: {
          kind: "rent",
          description: "Rent",
          unitPrice: 1,
          amountMinor: totalMinor,
        },
      },
    },
  });
  await postInvoice(db, row.id, "default-owner");
  return row;
}

const record = async (db, { id }, amount, extra = {}) =>
  (
    await recordDeposit(
      db,
      actor,
      {
        contractId: id,
        amount,
        date: "2026-12-01",
        method: "cash",
        requestKey: key(),
        ...extra,
      },
      today,
    )
  ).depositId;
const settle = (db, id, input, who = actor) =>
  settleDeposit(db, who, id, { date, requestKey: key(), ...input }, today);
const refund = (amount) => ({ type: "refunded", amount, method: "aba" });
const reverse = (db, id, transactionId, who = actor) =>
  reverseSettlement(
    db,
    who,
    id,
    transactionId,
    { reason: "Mistake", requestKey: key() },
    today,
  );

async function balance(db, { tenantId }, currency = "USD") {
  const scope = { tenantId, propertyIds: ["default"] };
  const totals = await ledgerTotals(db, scope, currency, {});
  assert.deepEqual(await reconcile(db, scope), []);
  return { owed: totals.debit - totals.credit, held: totals.depositHeld };
}
const view = (db, id) => depositDetail(db, ["default"], id);

// Collect 100, forfeit 15, refund 85: balance zero and rent unchanged (G11).
async function settlesInParts(db) {
  const lease = await contract(db, "D-1");
  const id = await record(db, lease, "100");
  assert.deepEqual(await balance(db, lease), { owed: 0n, held: 10000n });
  assert.equal((await view(db, id)).status, "held");

  await settle(db, id, {
    type: "forfeited",
    amount: "15",
    reason: "Broken door",
  });
  let row = await view(db, id);
  assert.equal(row.status, "partially_settled");
  assert.equal(row.remainingMinor, "8500");
  assert.deepEqual(await balance(db, lease), { owed: 0n, held: 8500n });

  // More than what is left, more than two decimals, before receipt, future.
  await rejects(settle(db, id, refund("85.01")), "CONFLICT");
  await rejects(settle(db, id, refund("1.001")), "INVALID_INPUT");
  await rejects(
    settle(db, id, { ...refund("1"), date: "2026-11-30" }),
    "INVALID_INPUT",
  );
  await rejects(
    settle(db, id, { ...refund("1"), date: "2026-12-21" }),
    "INVALID_INPUT",
  );

  await settle(db, id, refund("85"));
  row = await view(db, id);
  assert.equal(row.status, "settled");
  assert.deepEqual(
    [row.appliedMinor, row.refundedMinor, row.forfeitedMinor],
    ["0", "8500", "1500"],
  );
  assert.deepEqual(await balance(db, lease), { owed: 0n, held: 0n });
  await rejects(settle(db, id, refund("0.01")), "CONFLICT");
}

async function appliesAndReverses(db) {
  const lease = await contract(db, "D-2");
  const bill = await invoice(db, lease, 12000n);
  const id = await record(db, lease, "200");
  const apply = (amount, invoiceId = bill.id) =>
    settle(db, id, { type: "applied", amount, invoiceId });

  // Another contract's invoice, and more than the invoice still needs.
  const other = await invoice(db, await contract(db, "D-3"), 5000n);
  await rejects(apply("10", other.id), "NOT_FOUND");
  await rejects(apply("120.01"), "CONFLICT");
  assert.equal(
    await db.payment.count({ where: { tenantId: lease.tenantId } }),
    0,
  );

  await apply("20");
  const done = await apply("100");
  const paid = await db.invoice.findUniqueOrThrow({ where: { id: bill.id } });
  assert.equal(paid.status, "paid");
  const { payment } = await db.depositTransaction.findUniqueOrThrow({
    where: { id: done.transactionId },
    include: { payment: { include: { receipt: true, allocations: true } } },
  });
  assert.equal(payment.method, "security_deposit");
  assert.equal(payment.receipt, null);
  assert.equal(payment.allocations[0].invoiceId, bill.id);
  // The tenant is credited once: rent settled, 80 still held.
  assert.deepEqual(await balance(db, lease), { owed: 0n, held: 8000n });

  // Reversing reopens the invoice for exactly the reversed amount.
  await reverse(db, id, done.transactionId);
  const scope = { tenantId: lease.tenantId, propertyIds: ["default"] };
  const [open] = await outstandingInvoices(db, scope, "USD");
  assert.equal(open.dueMinor, "10000");
  assert.deepEqual(await balance(db, lease), { owed: 10000n, held: 18000n });
  const cancelled = await db.payment.findUniqueOrThrow({
    where: { id: payment.id },
  });
  assert.equal(cancelled.status, "refunded");
  const row = await view(db, id);
  assert.equal(row.appliedMinor, "2000");
  assert.equal(row.invoices[0].dueMinor, "10000");
  const [, original, linked] = row.transactions;
  assert.equal(original.reversed, true);
  assert.equal(linked.reversalOf, original.id);
  assert.equal(linked.reason, "Mistake");

  // Once only, and a reversal cannot itself be reversed.
  await rejects(reverse(db, id, original.id), "CONFLICT");
  await rejects(reverse(db, id, linked.id), "CONFLICT");

  // A refund and a forfeit reverse without touching rent.
  for (const input of [
    refund("30"),
    { type: "forfeited", amount: "40", reason: "Damage" },
  ]) {
    const { transactionId } = await settle(db, id, input);
    await reverse(db, id, transactionId);
  }
  assert.deepEqual(await balance(db, lease), { owed: 10000n, held: 18000n });

  // The invoice can be paid again after the reversal.
  await apply("100");
  assert.deepEqual(await balance(db, lease), { owed: 0n, held: 8000n });
}

async function settlesOnceAtATime(db) {
  // Two refunds of 70 from 100: only one fits.
  const lease = await contract(db, "D-4");
  const id = await record(db, lease, "100");
  const refunds = await Promise.allSettled([
    settle(db, id, refund("70")),
    settle(db, id, refund("70")),
  ]);
  assert.deepEqual(refunds.map((r) => r.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  assert.equal((await view(db, id)).remainingMinor, "3000");

  // Two deposits racing to pay one invoice: it is never overpaid.
  const bill = await invoice(db, lease, 5000n);
  const pair = [await record(db, lease, "50"), await record(db, lease, "50")];
  const applied = await Promise.allSettled(
    pair.map((deposit) =>
      settle(db, deposit, {
        type: "applied",
        amount: "50",
        invoiceId: bill.id,
      }),
    ),
  );
  assert.deepEqual(applied.map((r) => r.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  assert.equal(
    await db.paymentAllocation.count({ where: { invoiceId: bill.id } }),
    1,
  );

  // The same form sent twice settles once; a reused key for another amount
  // is refused.
  const again = { ...refund("10"), requestKey: key() };
  const twins = await Promise.all([
    settle(db, id, again),
    settle(db, id, again),
  ]);
  assert.equal(twins[0].transactionId, twins[1].transactionId);
  assert.equal((await view(db, id)).remainingMinor, "2000");
  await rejects(settle(db, id, { ...again, amount: "11" }), "CONFLICT");
}

async function recordsAndVoids(db) {
  const lease = await contract(db, "D-5", "KHR");
  await rejects(record(db, lease, "400000.5"), "INVALID_INPUT");
  await rejects(
    record(db, lease, "400000", { date: "2026-12-21" }),
    "INVALID_INPUT",
  );
  const requestKey = key();
  const id = await record(db, lease, "400000", { requestKey });
  assert.equal(await record(db, lease, "400000", { requestKey }), id);
  await rejects(record(db, lease, "500000", { requestKey }), "CONFLICT");
  assert.deepEqual(await balance(db, lease, "KHR"), {
    owed: 0n,
    held: 400000n,
  });

  // Void cancels an untouched deposit in full and for good.
  const voided = await settle(db, id, {
    type: "voided",
    reason: "Wrong tenant",
  });
  assert.equal((await view(db, id)).status, "voided");
  assert.deepEqual(await balance(db, lease, "KHR"), { owed: 0n, held: 0n });
  await rejects(reverse(db, id, voided.transactionId), "CONFLICT");
  await rejects(settle(db, id, refund("1")), "CONFLICT");

  // A partly settled deposit cannot be voided.
  const used = await record(db, lease, "400000");
  await settle(db, used, refund("100000"));
  await rejects(
    settle(db, used, { type: "voided", reason: "Late" }),
    "CONFLICT",
  );

  await db.contract.update({
    where: { id: lease.id },
    data: { status: "terminated" },
  });
  await rejects(record(db, lease, "1000"), "CONFLICT");
  // Settling still works after the contract ends.
  await settle(db, used, refund("300000"));
}

async function staysInScope(db) {
  const lease = await contract(db, "D-6");
  const id = await record(db, lease, "10");
  await rejects(settle(db, id, refund("1"), outsider), "NOT_FOUND");
  const { transactionId } = await settle(db, id, refund("1"));
  await rejects(reverse(db, id, transactionId, outsider), "NOT_FOUND");
  await rejects(
    recordDeposit(
      db,
      outsider,
      {
        contractId: lease.id,
        amount: "1",
        date,
        method: "cash",
        requestKey: key(),
      },
      today,
    ),
    "NOT_FOUND",
  );
  assert.equal(await depositDetail(db, ["other"], id), null);
  assert.equal(
    (await listDeposits(db, ["other"], { page: 1, limit: 10 })).total,
    0,
  );
  assert.deepEqual(await depositSummary(db, ["other"]), {
    held: {},
    applied: {},
    refunded: {},
    forfeited: {},
  });
}

async function listsAndSums(db) {
  const all = await listDeposits(db, ["default"], { page: 1, limit: 100 });
  assert.equal(all.total, await db.deposit.count());
  const sum = (field, currency) =>
    all.rows
      .filter((row) => row.currency === currency)
      .reduce((total, row) => total + BigInt(row[field]), 0n)
      .toString();
  const cards = await depositSummary(db, ["default"]);
  for (const currency of ["USD", "KHR"]) {
    assert.equal(cards.held[currency], sum("remainingMinor", currency));
    assert.equal(cards.applied[currency], sum("appliedMinor", currency));
    assert.equal(cards.refunded[currency], sum("refundedMinor", currency));
    assert.equal(cards.forfeited[currency], sum("forfeitedMinor", currency));
  }
  // The status filter in SQL agrees with the status of each row.
  for (const status of ["held", "partially_settled", "settled", "voided"]) {
    const some = await listDeposits(db, ["default"], {
      status,
      page: 1,
      limit: 100,
    });
    assert.ok(some.rows.every((row) => row.status === status));
    assert.equal(
      some.total,
      all.rows.filter((row) => row.status === status).length,
    );
  }
  const found = await listDeposits(db, ["default"], {
    q: "t d-1",
    page: 1,
    limit: 10,
  });
  assert.deepEqual(
    found.rows.map((row) => row.tenant),
    ["T D-1"],
  );
  const wild = await listDeposits(db, ["default"], {
    q: "%",
    page: 1,
    limit: 10,
  });
  assert.equal(wild.total, 0);
  const paged = await listDeposits(db, ["default"], { page: 2, limit: 2 });
  assert.deepEqual(paged.rows, all.rows.slice(2, 4));
}

async function keepsHistory(db) {
  const row = await db.depositTransaction.findFirstOrThrow();
  await assert.rejects(
    db.depositTransaction.update({
      where: { id: row.id },
      data: { amountMinor: 1n },
    }),
  );
  await assert.rejects(db.depositTransaction.delete({ where: { id: row.id } }));
  await assert.rejects(db.$executeRaw`TRUNCATE deposit_transactions`);
  // The database itself refuses a forfeit without a reason.
  await assert.rejects(
    db.depositTransaction.create({
      data: {
        depositId: row.depositId,
        type: "forfeited",
        amountMinor: 1n,
        transactionDate: day(date),
      },
    }),
  );
  const actions = await db.auditLog.groupBy({
    by: ["action"],
    where: { entity: "deposit" },
  });
  assert.deepEqual(actions.map((entry) => entry.action).sort(), [
    "deposit.applied",
    "deposit.forfeited",
    "deposit.record",
    "deposit.refunded",
    "deposit.reverse",
    "deposit.voided",
  ]);
}

test("deposits settle once, in scope, and reverse with their invoices", async () => {
  await withTestDatabase(
    async (db) => {
      await settlesInParts(db);
      await appliesAndReverses(db);
      await settlesOnceAtATime(db);
      await recordsAndVoids(db);
      await staysInScope(db);
      await listsAndSums(db);
      await keepsHistory(db);
    },
    async () => {},
  );
});
