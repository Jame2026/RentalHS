import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import {
  addOccupant,
  editOccupant,
  moveOutOccupant,
  renewContract,
  revealIdNumber,
  setCapacity,
  updateContract,
} from "../../../src/backend/modules/contracts/contract.actions.ts";
import {
  checkout,
  previewCheckout,
} from "../../../src/backend/modules/contracts/contract.checkout.ts";
import {
  addDocument,
  openDocument,
} from "../../../src/backend/modules/contracts/contract.documents.ts";
import { emailAgreement } from "../../../src/backend/modules/contracts/contract.email.ts";
import {
  contractDetail,
  listContracts,
} from "../../../src/backend/modules/contracts/contract.repository.ts";
import { startDueRenewals } from "../../../src/backend/modules/contracts/contract.rollover.ts";
import { settleContractDeposit } from "../../../src/backend/modules/contracts/contract.settlement.ts";
import { calculateContract } from "../../../src/backend/modules/billing/billing.calculator.ts";
import { generateInvoices } from "../../../src/backend/modules/billing/billing.generator.ts";
import { loadContracts } from "../../../src/backend/modules/billing/billing.repository.ts";
import {
  depositSummary,
  recordDeposit,
} from "../../../src/backend/modules/deposits/deposit.repository.ts";
import {
  ledgerTotals,
  reconcile,
  recordPayment,
} from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";
import { vacantRooms } from "../../../src/backend/modules/tenants/registration.repository.ts";

const day = (value) => new Date(value + "T00:00:00Z");
const iso = (value) => value?.toISOString().slice(0, 10) ?? null;
const actor = { userId: "default-owner", propertyIds: ["default"] };
const outsider = { userId: "default-owner", propertyIds: ["other"] };
const today = "2026-12-20";
const policy = { proration: "full", applyAdvance: false, dueDays: 7 };

let keys = 0;
const key = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;
const rejects = (promise, code) =>
  assert.rejects(
    promise,
    (error) => {
      assert.equal(error.code, code, error.stack);
      return true;
    },
    code,
  );
const outcomes = async (promises) =>
  (await Promise.allSettled(promises))
    .map((item) => (item.status === "fulfilled" ? "ok" : item.reason.code))
    .sort();
const detail = (db, id, on = today) => contractDetail(db, ["default"], id, on);

async function contract(db, unit, extra = {}) {
  const row = await db.contract.create({
    data: {
      startDate: day("2026-10-01"),
      endDate: day("2027-09-30"),
      status: "active",
      rent: 310,
      room: { create: { unit, rent: 310, floorId: "default-floor" } },
      tenants: {
        create: {
          isPrimary: true,
          tenant: {
            create: { name: "T " + unit, email: `${unit}@example.com` },
          },
        },
      },
      ...extra,
    },
    include: { tenants: true },
  });
  return { id: row.id, tenantId: row.tenants[0].tenantId, roomId: row.roomId };
}

const deposit = (db, { id }, amount) =>
  recordDeposit(
    db,
    actor,
    {
      contractId: id,
      amount,
      date: "2026-10-01",
      method: "cash",
      requestKey: key(),
    },
    today,
  );

async function bill(db, { id }, period, on = period + "-01") {
  const context = { period, exchangeRate: null, policy };
  const [input] = await loadContracts(db, ["default"], period, [id]);
  const { totalMinor } = calculateContract(input, context);
  const [result] = await generateInvoices(
    db,
    { actorId: actor.userId, propertyIds: ["default"], today: on, context },
    [{ id, expectedTotalMinor: totalMinor }],
    (error) => {
      throw error;
    },
  );
  return { ...result, totalMinor };
}

async function balance(db, { tenantId }) {
  const scope = { tenantId, propertyIds: ["default"] };
  const totals = await ledgerTotals(db, scope, "USD", {});
  assert.deepEqual(await reconcile(db, scope), []);
  return { owed: totals.debit - totals.credit, held: totals.depositHeld };
}

const terms = (extra = {}) => ({
  endDate: "2027-09-30",
  rent: "310",
  waterFee: "0",
  internetFee: "0",
  maintenanceFee: "0",
  electricityRate: "",
  waterRate: "",
  dueDay: "",
  ...extra,
});
const settlement = (mode, extra = {}) => ({
  mode,
  applied: "0",
  refunded: "0",
  forfeited: "0",
  method: "aba",
  reference: "",
  date: today,
  reason: "",
  ...extra,
});

// The tenant counts as living there, two people cannot take the last place at
// once, and a stay is closed rather than deleted.
async function occupants(db) {
  const c = await contract(db, "OC");
  const person = (name, extra = {}) => ({
    name,
    relationship: "Sister",
    contact: "012 000 111",
    email: "",
    birthDate: "2000-02-03",
    idNumber: "012345678",
    stayFrom: "2026-10-05",
    requestKey: key(),
    ...extra,
  });
  assert.equal((await detail(db, c.id)).occupantCount, 1);
  await setCapacity(db, actor, c.id, 2);
  const input = person("A");
  assert.deepEqual(
    await outcomes([
      addOccupant(db, actor, c.id, input),
      addOccupant(db, actor, c.id, person("B")),
    ]),
    ["CONFLICT", "ok"],
  );
  await rejects(addOccupant(db, actor, c.id, person("C")), "CONFLICT");
  await rejects(addOccupant(db, outsider, c.id, person("C")), "NOT_FOUND");
  const view = await detail(db, c.id);
  assert.equal(view.occupantCount, 2);
  const main = view.occupants.find((row) => row.tenantId);
  const added = view.occupants.find((row) => !row.tenantId);
  assert.equal(added.idMasked, "•••••5678");
  assert.ok(!JSON.stringify(view).includes("012345678"));

  // The number survives an edit that leaves it blank.
  const edit = person("A2", { idNumber: "" });
  delete edit.requestKey;
  await editOccupant(db, actor, c.id, added.id, edit);
  assert.deepEqual(await revealIdNumber(db, actor, c.id, added.id), {
    idNumber: "012345678",
  });
  await rejects(revealIdNumber(db, outsider, c.id, added.id), "NOT_FOUND");
  assert.equal(
    await db.auditLog.count({
      where: { action: "occupant.revealId", entityId: c.id },
    }),
    1,
  );

  await rejects(
    moveOutOccupant(db, actor, c.id, main.id, today, today),
    "CONFLICT",
  );
  await rejects(
    moveOutOccupant(db, actor, c.id, added.id, "2026-12-21", today),
    "INVALID_INPUT",
  );
  await moveOutOccupant(db, actor, c.id, added.id, "2026-12-10", today);
  const again = person("D");
  assert.equal((await addOccupant(db, actor, c.id, again)).duplicate, false);
  assert.equal((await addOccupant(db, actor, c.id, again)).duplicate, true);
  const after = await detail(db, c.id);
  assert.equal(after.occupants.length, 3);
  assert.equal(after.occupantCount, 2);
}

// New terms reach the next bill only. Water is a fixed fee or metered.
async function editing(db) {
  const c = await contract(db, "ED");
  const meter = (utility, serial, values) =>
    db.meter.create({
      data: {
        roomId: c.roomId,
        utility,
        serial,
        readings: {
          create: values.map(([date, value]) => ({
            readingDate: day(date),
            value,
          })),
        },
      },
    });
  const values = [
    ["2026-10-31", 10],
    ["2026-11-30", 20],
    ["2026-12-19", 32],
  ];
  await meter("electricity", "ED-E", values);
  await meter("water", "ED-W", values);
  await db.utilityRate.createMany({
    data: ["electricity", "water"].map((utility) => ({
      propertyId: "default",
      utility,
      unitPrice: 0.5,
      effectiveFrom: day("2026-01-01"),
    })),
  });
  const before = await detail(db, c.id);
  assert.deepEqual(before.waterRate, {
    unitPrice: "0.5",
    currency: "USD",
    isDefault: true,
    basis: "metered",
  });
  const november = await bill(db, c, "2026-11");
  assert.equal(november.totalMinor, 31000n + 500n + 500n);

  const input = terms({
    rent: "350",
    waterFee: "4",
    internetFee: "5",
    electricityRate: "0.25",
    dueDay: "16",
    version: before.version,
  });
  await rejects(updateContract(db, outsider, c.id, input), "NOT_FOUND");
  await updateContract(db, actor, c.id, input);
  // A second editor, or a double click, holds an old version.
  await rejects(updateContract(db, actor, c.id, input), "CONFLICT");

  const december = await bill(db, c, "2026-12", "2026-12-20");
  // Rent 350, water 4 fixed, internet 5, electricity 12 × 0.25.
  assert.equal(december.totalMinor, 35000n + 400n + 500n + 300n);
  const invoices = await db.invoice.findMany({
    where: { contractId: c.id },
    orderBy: { period: "asc" },
    include: { items: true },
  });
  assert.equal(invoices[0].totalMinor, 32000n);
  assert.equal(iso(invoices[1].dueDate), "2027-01-16");
  assert.equal(
    invoices[1].items.some((item) => item.kind === "water"),
    false,
  );
  const view = await detail(db, c.id);
  assert.equal(view.electricityRate.isDefault, false);
  assert.equal(view.daysRemaining, 284);
  assert.equal(view.state, "active");
  assert.equal(view.currencies.electricityRate, "USD");

  // Riel fees and rates on a dollar contract stay exact.
  const riel = terms({
    waterFee: "10000",
    trashFee: "2000",
    electricityRate: "1000",
    currencies: { waterFee: "KHR", trashFee: "KHR", electricityRate: "KHR" },
    version: view.version,
  });
  await rejects(
    updateContract(db, actor, c.id, { ...riel, waterFee: "0.5" }),
    "INVALID_INPUT",
  );
  await updateContract(db, actor, c.id, riel);
  const inRiel = await detail(db, c.id);
  assert.equal(inRiel.waterFeeMinor, "10000");
  assert.deepEqual(inRiel.currencies, {
    waterFee: "KHR",
    trashFee: "KHR",
    internetFee: "USD",
    maintenanceFee: "USD",
    electricityRate: "KHR",
  });
  assert.equal(inRiel.electricityRate.currency, "KHR");
  const [january] = await loadContracts(db, ["default"], "2027-01", [c.id]);
  assert.deepEqual(january.electricity.rate, {
    unitPrice: "1000",
    currency: "KHR",
  });
  const context = { period: "2027-01", policy };
  assert.ok(
    calculateContract(january, {
      ...context,
      exchangeRate: null,
    }).issues.includes("missingExchangeRate"),
  );
  // Rent 310.00, water 2.50 and trash 0.50 at 4,000.
  const converted = calculateContract(january, {
    ...context,
    exchangeRate: { rate: "4000", date: "2026-01-01" },
  });
  assert.equal(converted.feesMinor, 300n);
  assert.equal((await detail(db, c.id, "2027-10-05")).daysRemaining, -5);
  assert.equal((await detail(db, c.id, "2027-10-05")).state, "expired");
}

// Each way to settle from the contract page.
async function settling(db) {
  const start = async (unit, amount = "400") => {
    const c = await contract(db, unit);
    await deposit(db, c, amount);
    await bill(db, c, "2026-10");
    await bill(db, c, "2026-11");
    return c;
  };
  const settle = (c, input, expected, requestKey = key(), who = actor) =>
    settleContractDeposit(
      db,
      who,
      c.id,
      {
        ...input,
        requestKey,
        expected: { applied: "0", refunded: "0", forfeited: "0", ...expected },
      },
      today,
    );
  const view = async (c) => {
    const { deposit: d, invoices } = await detail(db, c.id);
    return [d.appliedMinor, d.refundedMinor, d.forfeitedMinor, d.heldMinor]
      .concat(invoices.map((row) => row.dueMinor))
      .join();
  };

  // a. Oldest invoice first; 620 owed, 400 held, so 220 is still owed.
  const a = await start("SA");
  const pay = settlement("apply");
  await rejects(settle(a, pay, { applied: "40001" }), "CONFLICT");
  await rejects(
    settle(a, pay, { applied: "40000" }, key(), outsider),
    "NOT_FOUND",
  );
  assert.equal(await view(a), "0,0,0,40000,31000,31000");
  const twice = key();
  const [one, two] = await Promise.all([
    settle(a, pay, { applied: "40000" }, twice),
    settle(a, pay, { applied: "40000" }, twice),
  ]);
  assert.deepEqual([one.duplicate, two.duplicate].sort(), [false, true]);
  assert.equal(await view(a), "40000,0,0,0,22000");
  assert.deepEqual(await balance(db, a), { owed: 22000n, held: 0n });
  await rejects(settle(a, pay, {}), "CONFLICT");

  // The rest goes back when the deposit covers everything.
  const rest = await start("SR", "700");
  await settle(rest, pay, { applied: "62000", refunded: "8000" });
  assert.equal(await view(rest), "62000,8000,0,0");

  const b = await start("SB");
  await settle(b, settlement("refund"), { refunded: "40000" });
  assert.equal(await view(b), "0,40000,0,0,31000,31000");
  assert.deepEqual(await balance(db, b), { owed: 62000n, held: 0n });

  const c = await start("SC");
  await rejects(
    settle(c, settlement("forfeit"), { forfeited: "40000" }),
    "INVALID_INPUT",
  );
  await settle(c, settlement("forfeit", { reason: "Damage" }), {
    forfeited: "40000",
  });
  assert.equal(await view(c), "0,0,40000,0,31000,31000");

  const d = await start("SD");
  const custom = (applied, refunded, forfeited) =>
    settlement("split", { applied, refunded, forfeited, reason: "Door" });
  await rejects(settle(d, custom("100", "100", "100"), {}), "INVALID_INPUT");
  // Two different settlements at once: only one finds the money.
  const parts = { applied: "35000", refunded: "2000", forfeited: "3000" };
  assert.deepEqual(
    await outcomes([
      settle(d, custom("350", "20", "30"), parts),
      settle(d, custom("350", "20", "30"), parts),
    ]),
    ["CONFLICT", "ok"],
  );
  assert.equal(await view(d), "35000,2000,3000,0,27000");
  assert.deepEqual(await balance(db, d), { owed: 27000n, held: 0n });
}

// The old contract runs to its last day, then the new one takes over the room,
// the people and the same deposit.
async function renewing(db) {
  const c = await contract(db, "RN", { endDate: day("2026-12-24") });
  await deposit(db, c, "200");
  await addOccupant(db, actor, c.id, {
    name: "Friend",
    relationship: "Friend",
    contact: "",
    email: "",
    birthDate: "",
    idNumber: "",
    stayFrom: "2026-10-05",
    requestKey: key(),
  });
  const input = (extra = {}) => ({
    ...terms({ rent: "620", internetFee: "5", endDate: "2027-12-24" }),
    startDate: "2026-12-25",
    requestKey: key(),
    ...extra,
  });
  const renew = (request, who = actor) =>
    renewContract(db, who, c.id, request, today);
  await rejects(renew(input({ startDate: "2026-12-24" })), "INVALID_INPUT");
  await rejects(renew(input(), outsider), "NOT_FOUND");

  // Someone else has the room from February.
  const other = await db.contract.create({
    data: {
      roomId: c.roomId,
      status: "scheduled",
      startDate: day("2027-02-01"),
      rent: 1,
    },
  });
  await rejects(renew(input()), "CONFLICT");
  await db.contract.delete({ where: { id: other.id } });

  const request = input();
  assert.deepEqual(await outcomes([renew(request), renew(input())]), [
    "CONFLICT",
    "ok",
  ]);
  const before = await detail(db, c.id);
  assert.equal(before.state, "active");
  const next = before.renewedBy.id;
  if (next === request.requestKey)
    assert.equal((await renew(request)).duplicate, true);
  const waiting = await detail(db, next);
  assert.equal(waiting.state, "scheduled");
  assert.equal(waiting.occupantCount, 2);
  assert.equal(waiting.deposit, null);
  await rejects(
    updateContract(db, actor, c.id, {
      ...terms({ endDate: "2027-01-10" }),
      version: before.version,
    }),
    "CONFLICT",
  );

  // December is shared: 24 days at 310, then 7 days at 620 plus the fee.
  const first = await bill(db, c, "2026-12", "2026-12-20");
  assert.equal(first.totalMinor, 24000n);
  assert.equal(await startDueRenewals(db, "2026-12-24"), 0);
  const held = await depositSummary(db, ["default"]);
  const money = await balance(db, c);
  await Promise.all([
    startDueRenewals(db, "2026-12-25"),
    startDueRenewals(db, "2026-12-25"),
  ]);
  assert.deepEqual(await depositSummary(db, ["default"]), held);
  assert.deepEqual(await balance(db, c), money);
  const old = await detail(db, c.id, "2026-12-26");
  const now = await detail(db, next, "2026-12-26");
  assert.deepEqual([old.state, now.state], ["renewed", "active"]);
  assert.equal(old.occupantCount, 0);
  assert.equal(now.occupantCount, 2);
  assert.equal(now.deposit.heldMinor, "20000");
  assert.equal(old.deposit, null);
  const second = await bill(db, { id: next }, "2026-12", "2026-12-26");
  assert.equal(second.totalMinor, 14000n + 500n);
  // The carried deposit can still pay the old contract's bill.
  assert.deepEqual(
    now.invoices.map((row) => row.dueMinor),
    ["24000"],
  );
}

const checkoutInput = (extra = {}) => ({
  moveOutDate: "2026-12-15",
  readings: [],
  charges: [],
  settlement: settlement("apply"),
  ...extra,
});

// A month without its own bill: rent by the day, last reading and damage,
// then the advance and the deposit. The preview must save nothing.
async function leaving(db) {
  const c = await contract(db, "CO");
  await deposit(db, c, "300");
  await bill(db, c, "2026-10");
  await recordPayment(db, actor.userId, ["default"], {
    tenantId: c.tenantId,
    amount: "410",
    currency: "USD",
    method: "cash",
    date: "2026-11-20",
    requestKey: key(),
  });
  const meter = await db.meter.create({
    data: {
      roomId: c.roomId,
      utility: "electricity",
      serial: "CO-E",
      readings: { create: { readingDate: day("2026-11-30"), value: 100 } },
    },
  });
  const counts = async () =>
    Promise.all([
      db.invoice.count(),
      db.payment.count(),
      db.meterReading.count(),
      db.tenantCharge.count(),
      db.depositTransaction.count(),
      db.tenantLedgerEntry.count(),
      db.auditLog.count(),
      db.contract.count({ where: { status: "active" } }),
      db.contractOccupant.count({ where: { movedOutOn: null } }),
    ]);
  const input = checkoutInput({
    readings: [{ meterId: meter.id, value: "140" }],
    charges: [{ description: "Broken window", amount: "25" }],
  });
  const before = await counts();
  const look = (extra) =>
    previewCheckout(db, actor, c.id, { ...input, ...extra }, today);

  assert.deepEqual((await look({ readings: [] })).issues, ["missingReading"]);
  await rejects(
    look({ readings: [{ meterId: meter.id, value: "99" }] }),
    "INVALID_INPUT",
  );
  await rejects(look({ moveOutDate: "2026-12-21" }), "INVALID_INPUT");
  const preview = await look();
  // 15 of 31 days × 310 = 150, 40 kWh × 0.5 = 20, damage 25. The advance of
  // 100 goes first, the deposit pays 95 and 205 goes back.
  assert.deepEqual(preview.issues, []);
  assert.deepEqual(preview.unbilledMonths, ["2026-11"]);
  assert.deepEqual(preview.totals, {
    invoiceMinor: "19500",
    advanceMinor: "10000",
    appliedMinor: "9500",
    refundedMinor: "20500",
    forfeitedMinor: "0",
    debtMinor: "0",
  });
  assert.deepEqual(await counts(), before);

  const confirm = (extra = {}, who = actor) =>
    checkout(
      db,
      who,
      c.id,
      { ...input, expected: preview.totals, requestKey: key(), ...extra },
      today,
    );
  await rejects(confirm({}, outsider), "NOT_FOUND");
  await rejects(confirm({ settlement: null }), "INVALID_INPUT");
  await rejects(
    confirm({ expected: { ...preview.totals, refundedMinor: "1" } }),
    "CONFLICT",
  );
  assert.deepEqual(await counts(), before);

  // The very last write fails: everything before it must be undone.
  await db.$executeRawUnsafe(`
 CREATE FUNCTION fail_checkout() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN IF NEW.action = 'contract.checkout' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END; $$`);
  await db.$executeRawUnsafe(
    "CREATE TRIGGER fail_checkout BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_checkout()",
  );
  await assert.rejects(confirm(), /test failure/);
  await db.$executeRawUnsafe("DROP TRIGGER fail_checkout ON audit_logs");
  await db.$executeRawUnsafe("DROP FUNCTION fail_checkout()");
  assert.deepEqual(await counts(), before);
  assert.equal((await detail(db, c.id)).state, "active");

  const requestKey = key();
  const results = await Promise.all([
    confirm({ requestKey }),
    confirm({ requestKey }),
  ]);
  assert.deepEqual(results.map((row) => row.duplicate).sort(), [false, true]);
  await rejects(confirm(), "CONFLICT");
  const after = await detail(db, c.id);
  assert.equal(after.state, "ended");
  assert.equal(after.movedOutOn, "2026-12-15");
  assert.equal(after.occupantCount, 0);
  assert.equal(after.occupants[0].movedOutOn, "2026-12-15");
  assert.equal(after.deposit.status, "settled");
  assert.deepEqual(after.invoices, []);
  assert.deepEqual(await balance(db, c), { owed: 0n, held: 0n });
  const vacant = await vacantRooms(db, ["default"]);
  assert.ok(vacant.some((room) => room.id === c.roomId));
  const finals = await db.invoice.findMany({
    where: { contractId: c.id, kind: "final" },
  });
  assert.equal(finals.length, 1);
  assert.equal(finals[0].status, "paid");
  assert.match(finals[0].number, /^INV-202612-/);
}

// December was billed already, and a renewal was waiting.
async function leavingBilledMonth(db) {
  const c = await contract(db, "CB", { endDate: day("2026-12-31") });
  await deposit(db, c, "100");
  await bill(db, c, "2026-12");
  const renewal = key();
  await renewContract(
    db,
    actor,
    c.id,
    { ...terms({ endDate: "" }), startDate: "2027-01-01", requestKey: renewal },
    today,
  );
  const look = (charges) =>
    previewCheckout(
      db,
      actor,
      c.id,
      checkoutInput({ charges, settlement: settlement("apply") }),
      today,
    );
  // Nothing new to bill, so no invoice; 310 stays owed less the deposit.
  const none = await look([]);
  assert.equal(none.totals.invoiceMinor, "0");
  assert.equal(none.totals.debtMinor, "21000");
  // Rent already billed is not given back for the 16 days left.
  const charges = [{ description: "Door", amount: "200" }];
  const preview = await look(charges);
  assert.equal(preview.totals.invoiceMinor, "20000");
  assert.equal(preview.totals.debtMinor, "41000");
  assert.ok(preview.cancelsRenewal);
  await checkout(
    db,
    actor,
    c.id,
    {
      ...checkoutInput({ charges }),
      expected: preview.totals,
      requestKey: key(),
    },
    today,
  );
  assert.equal((await detail(db, renewal)).state, "cancelled");
  assert.equal(await startDueRenewals(db, "2027-02-01"), 0);
  assert.equal(
    (await db.contract.findUniqueOrThrow({ where: { id: renewal } })).status,
    "draft",
  );
  assert.deepEqual(await balance(db, c), { owed: 41000n, held: 0n });
  // A move-out before a month that is billed already is refused.
  const late = await contract(db, "CL");
  await bill(db, late, "2026-11");
  await bill(db, late, "2026-12");
  const early = await previewCheckout(
    db,
    actor,
    late.id,
    checkoutInput({ moveOutDate: "2026-11-20", settlement: null }),
    today,
  );
  assert.deepEqual(early.issues, ["laterInvoice"]);
}

async function documents(db, folder) {
  const c = await contract(db, "DC");
  const pdf = new TextEncoder().encode("%PDF-1.7 signed");
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const add = (name, bytes, requestKey = key(), who = actor) =>
    addDocument(db, who, c.id, { name, bytes }, requestKey);
  await rejects(
    add("scan.pdf", new TextEncoder().encode("<html>")),
    "INVALID_INPUT",
  );
  const large = new Uint8Array(10 * 1024 * 1024 + 1);
  large.set(pdf);
  await rejects(add("big.pdf", large), "INVALID_INPUT");
  await rejects(add("scan.pdf", pdf, key(), outsider), "NOT_FOUND");
  const requestKey = key();
  await add("../../កិច្ចសន្យា.exe", pdf, requestKey);
  assert.equal((await add("x.pdf", pdf, requestKey)).duplicate, true);
  await add("photo.png", png);
  const view = await detail(db, c.id);
  assert.deepEqual(
    view.documents.map((row) => [row.fileName, row.mimeType, row.current]),
    [
      ["photo.png", "image/png", true],
      ["កិច្ចសន្យា.pdf", "application/pdf", false],
    ],
  );
  const file = await openDocument(db, actor, c.id, requestKey);
  assert.deepEqual(new Uint8Array(file.bytes), pdf);
  await rejects(openDocument(db, outsider, c.id, requestKey), "NOT_FOUND");
  const another = await contract(db, "DX");
  await rejects(openDocument(db, actor, another.id, requestKey), "NOT_FOUND");
  // Rejected and repeated uploads leave nothing behind.
  assert.equal(readdirSync(path.join(folder, "agreements")).length, 2);
}

async function emails(db) {
  const c = await contract(db, "EM");
  const sent = [];
  const mail = {
    subject: "Agreement",
    send: async (to) => void sent.push(to),
  };
  const send = (extra = {}, message = mail, who = actor) =>
    emailAgreement(
      db,
      who,
      c.id,
      {
        recipient: "EM@example.com",
        language: "km",
        requestKey: key(),
        ...extra,
      },
      message,
    );
  await rejects(send({ recipient: "else@example.com" }), "CONFLICT");
  await rejects(send({}, mail, outsider), "NOT_FOUND");
  const requestKey = key();
  const results = await Promise.all([
    send({ requestKey }),
    send({ requestKey }),
  ]);
  assert.equal(results.filter((row) => row.duplicate).length, 1);
  assert.deepEqual(sent, ["EM@example.com"]);
  const failed = await send(
    {},
    {
      subject: "Agreement",
      send: async () => {
        throw Object.assign(new Error("user secret@host refused"), {
          code: "EAUTH",
        });
      },
    },
  );
  assert.equal(failed.status, "failed");
  const logs = await db.emailLog.findMany({
    where: { contractId: c.id },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(
    logs.map((row) => [row.status, row.error]),
    [
      ["sent", null],
      ["failed", "EAUTH"],
    ],
  );
}

async function listing(db) {
  const list = (query) =>
    listContracts(db, ["default"], { page: 1, limit: 100, ...query }, today);
  const all = await list({});
  for (const state of [
    "active",
    "ended",
    "cancelled",
    "renewed",
    "scheduled",
  ]) {
    const { rows, total } = await list({ state });
    assert.equal(total, all.rows.filter((row) => row.state === state).length);
    assert.ok(rows.every((row) => row.state === state));
  }
  assert.equal((await list({ q: "t co" })).total, 1);
  assert.equal(
    (await listContracts(db, ["other"], { page: 1, limit: 10 }, today)).total,
    0,
  );
}

test("contract details: occupants, terms, settlement, renewal, checkout, files and email", async () => {
  const folder = mkdtempSync(path.join(tmpdir(), "rhms-files-"));
  process.env.STORAGE_DIR = folder;
  try {
    await withTestDatabase(
      async () => {},
      async (db) => {
        await occupants(db);
        await editing(db);
        await settling(db);
        await renewing(db);
        await leaving(db);
        await leavingBilledMonth(db);
        await documents(db, folder);
        await emails(db);
        await listing(db);
      },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
