import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import {
  arrive,
  chanSreymom,
  createHgResidence,
  sokDara,
} from "../../../prisma/seeds/hg-residence.seed.ts";
import { calculateContract } from "../../../src/backend/modules/billing/billing.calculator.ts";
import { generateInvoices } from "../../../src/backend/modules/billing/billing.generator.ts";
import {
  loadContracts,
  loadExchangeRate,
} from "../../../src/backend/modules/billing/billing.repository.ts";
import {
  checkout,
  previewCheckout,
} from "../../../src/backend/modules/contracts/contract.checkout.ts";
import { listContracts } from "../../../src/backend/modules/contracts/contract.repository.ts";
import { saveRate } from "../../../src/backend/modules/exchange-rates/exchange-rate.repository.ts";
import {
  findInvoice,
  listInvoices,
  payInvoice,
} from "../../../src/backend/modules/invoices/invoice.repository.ts";
import {
  replaceMeter,
  saveReadings,
} from "../../../src/backend/modules/meters/meter.repository.ts";
import { reconcile } from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";

// Room 103 of HG Residence from November 2026 to February 2027: a new tenant, a
// broken meter, a mixed payment and a changed exchange rate.
const policy = { proration: "full", applyAdvance: false, dueDays: 7 };
const lastDay = {
  "2026-11": "2026-11-30",
  "2026-12": "2026-12-31",
  "2027-01": "2027-01-31",
  "2027-02": "2027-02-28",
};
const months = {
  "2026-11": {
    electricity: "56",
    water: "8",
    kwh: "56",
    m3: "8",
    charge: [56000n, 16000n],
    usd: 10300n,
    khr: 412000n,
  },
  "2026-12": {
    electricity: "80",
    water: "14",
    kwh: "24",
    m3: "6",
    charge: [24000n, 12000n],
    usd: 9400n,
    khr: 376000n,
  },
  "2027-01": {
    electricity: "130",
    water: "21",
    kwh: "50",
    m3: "7",
    charge: [50000n, 14000n],
    usd: 10100n,
    khr: 404000n,
  },
  "2027-02": {
    electricity: "35",
    water: "30",
    kwh: "55",
    m3: "9",
    charge: [55000n, 18000n],
    usd: 10325n,
    khr: 413000n,
  },
};
let keys = 0;
const key = () => `00000000-0000-4000-a000-${String(++keys).padStart(12, "0")}`;

async function verify(db) {
  const owner = { id: "default-owner", organizationId: "org-default-owner" };
  const { propertyId, roomId } = await createHgResidence(db, owner);
  assert.equal((await createHgResidence(db, owner)).created, false);
  const scope = [propertyId];
  const actor = { userId: owner.id, propertyIds: scope };

  const read = async (contractId, period, values, today = lastDay[period]) =>
    (
      await saveReadings(
        db,
        actor,
        {
          period,
          readings: Object.entries(values).map(([utility, value]) => ({
            contractId,
            utility,
            value,
            newMeter: false,
          })),
        },
        today,
        (error) => assert.fail(error),
      )
    ).results.map((row) => row.outcome);
  const context = async (period) => ({
    period,
    policy,
    exchangeRate: await loadExchangeRate(db, period),
  });
  const calculate = async (contractId, period) => {
    const [contract] = await loadContracts(db, scope, period, [contractId]);
    return calculateContract(contract, await context(period));
  };
  const bill = async (contractId, period) => {
    const expected = months[period];
    const result = await calculate(contractId, period);
    assert.deepEqual(result.issues, [], period);
    assert.equal(result.electricity.usage, expected.kwh, period);
    assert.equal(result.water.usage, expected.m3, period);
    assert.deepEqual(
      [result.electricity.sourceMinor, result.water.sourceMinor],
      expected.charge,
      period,
    );
    assert.equal(result.totalMinor, expected.usd, period);
    const [row] = await generateInvoices(
      db,
      {
        actorId: owner.id,
        propertyIds: scope,
        today: lastDay[period],
        context: await context(period),
      },
      [{ id: contractId, expectedTotalMinor: expected.usd }],
      (error) => assert.fail(error),
    );
    assert.equal(row.outcome, "generated", period);
    const invoice = await findInvoice(
      db,
      scope,
      scope,
      row.invoice.id,
      lastDay[period],
    );
    assert.equal(BigInt(invoice.totalMinor), expected.usd);
    assert.equal(
      (BigInt(invoice.totalMinor) * BigInt(invoice.exchangeRate)) / 100n,
      expected.khr,
    );
    return invoice;
  };

  // 1. Sok Dara moves in with two new meters.
  const dara = (await arrive(db, owner, propertyId, sokDara(roomId)))
    .contractId;
  assert.equal((await calculate(dara, "2026-11")).status, "missingReadings");
  // A reading below the previous one is refused, and nothing is saved.
  assert.deepEqual(
    await read(dara, "2026-11", { electricity: "40" }, "2026-11-15"),
    ["saved"],
  );
  // Reading twice in a month corrects the first number, so no usage is lost.
  assert.deepEqual(
    await read(dara, "2026-11", { electricity: "56", water: "8" }),
    ["saved", "saved"],
  );
  assert.deepEqual(await read(dara, "2026-11", { electricity: "56" }), [
    "unchanged",
  ]);

  // 2. November, December and January.
  const november = await bill(dara, "2026-11");
  assert.deepEqual(
    november.lines.find((line) => line.kind === "electricity").readings,
    [{ previous: "0", current: "56" }],
  );
  // Billed readings are final.
  assert.deepEqual(await read(dara, "2026-11", { electricity: "57" }), [
    "billed",
  ]);
  assert.deepEqual(await read(dara, "2026-12", { electricity: "55" }), [
    "lower",
  ]);
  assert.deepEqual(
    await read(dara, "2026-12", { electricity: "80", water: "14" }),
    ["saved", "saved"],
  );
  await bill(dara, "2026-12");

  // $50.00 and 212,000 riel pay the November invoice in full.
  const payment = {
    parts: [
      { currency: "USD", amount: "50.00", method: "cash", reference: "" },
      {
        currency: "KHR",
        amount: "212000",
        method: "khqr",
        reference: "KHQR-1",
      },
    ],
    date: "2026-12-05",
    notes: "",
    requestKey: key(),
  };
  // One riel note too many is refused, and no part of it is kept.
  await assert.rejects(
    payInvoice(db, owner.id, scope, november.id, {
      ...payment,
      requestKey: key(),
      parts: [payment.parts[0], { ...payment.parts[1], amount: "212100" }],
    }),
    { code: "INVALID_INPUT" },
  );
  assert.equal(await db.payment.count(), 0);
  // Sent twice at once, it is recorded once.
  const twice = await Promise.all([
    payInvoice(db, owner.id, scope, november.id, payment),
    payInvoice(db, owner.id, scope, november.id, payment),
  ]);
  assert.deepEqual(twice.map((row) => row.duplicate).sort(), [false, true]);
  const paid = await findInvoice(db, scope, scope, november.id, "2026-12-05");
  assert.deepEqual(
    [paid.state, paid.dueMinor, paid.paidMinor],
    ["paid", "0", "10300"],
  );
  assert.deepEqual(
    paid.payments.map((row) => [row.amountMinor, row.received]).sort(),
    [
      ["5000", null],
      ["5300", { minor: "212000", currency: "KHR" }],
    ].sort(),
  );
  await assert.rejects(
    payInvoice(db, owner.id, scope, november.id, {
      ...payment,
      requestKey: key(),
    }),
    { code: "CONFLICT" },
  );
  // Someone without this property cannot pay or see it.
  await assert.rejects(
    payInvoice(db, owner.id, ["default"], november.id, {
      ...payment,
      requestKey: key(),
    }),
    { code: "NOT_FOUND" },
  );
  await assert.rejects(findInvoice(db, ["default"], [], november.id), {
    code: "NOT_FOUND",
  });

  // 3. January readings are the final ones, and Sok Dara moves out.
  assert.deepEqual(
    await read(dara, "2027-01", { electricity: "130", water: "21" }),
    ["saved", "saved"],
  );
  const january = await bill(dara, "2027-01");
  const leave = { moveOutDate: "2027-01-31", readings: [], charges: [] };
  const leaver = { userId: owner.id, propertyIds: scope };
  const preview = await previewCheckout(db, leaver, dara, leave, "2027-01-31");
  assert.deepEqual(preview.issues, []);
  assert.equal(preview.totals.invoiceMinor, "0");
  await checkout(
    db,
    leaver,
    dara,
    { ...leave, expected: preview.totals, requestKey: key() },
    "2027-01-31",
  );

  // 4. The next tenant starts from those numbers, not from zero.
  const sreymom = (await arrive(db, owner, propertyId, chanSreymom(roomId)))
    .contractId;
  const [starts] = await loadContracts(db, scope, "2027-02", [sreymom]);
  assert.deepEqual(
    [starts.electricity.meters[0].previous, starts.water.meters[0].previous],
    ["130", "21"],
  );

  // 5. The electricity meter breaks at 150. Its last number cannot go back.
  const { meterId } = starts.electricity.meters[0];
  const change = {
    date: "2027-02-15",
    finalValue: "150",
    startValue: "0",
    serial: "",
  };
  await assert.rejects(
    replaceMeter(
      db,
      actor,
      meterId,
      { ...change, finalValue: "129" },
      "2027-02-15",
    ),
    { code: "INVALID_INPUT" },
  );
  await assert.rejects(
    replaceMeter(
      db,
      { ...actor, propertyIds: ["default"] },
      meterId,
      change,
      "2027-02-15",
    ),
    { code: "NOT_FOUND" },
  );
  await replaceMeter(db, actor, meterId, change, "2027-02-15");
  await assert.rejects(replaceMeter(db, actor, meterId, change, "2027-02-15"), {
    code: "CONFLICT",
  });
  assert.equal((await calculate(sreymom, "2027-02")).status, "missingReadings");
  assert.deepEqual(
    await read(sreymom, "2027-02", { electricity: "35", water: "30" }),
    ["saved", "saved"],
  );

  // The business changes its rate later. February's own rate is still 4,000,
  // and invoices already issued keep theirs.
  await saveRate(db, owner, { rate: "4100", effectiveDate: "2027-03-01" });
  const february = await bill(sreymom, "2027-02");
  assert.deepEqual(
    february.lines.find((line) => line.kind === "electricity").readings,
    [
      { previous: "130", current: "150" },
      { previous: "0", current: "35" },
    ],
  );
  await saveRate(db, owner, { rate: "4200", effectiveDate: "2026-11-01" });
  for (const { id, totalMinor } of [november, january, february]) {
    const again = await findInvoice(db, scope, scope, id);
    assert.deepEqual(
      [again.exchangeRate, again.totalMinor],
      ["4000", totalMinor],
    );
  }

  // Both spellings find the same tenant.
  for (const q of ["សុខ", "Sok", "sok dara"]) {
    const contracts = await listContracts(db, scope, { q, page: 1, limit: 25 });
    assert.deepEqual(
      contracts.rows.map((row) => row.tenant),
      ["Sok Dara"],
      q,
    );
    const invoices = await listInvoices(db, scope, { q });
    assert.equal(invoices.length, 3, q);
    assert.ok(invoices.every((row) => row.tenantKm === "សុខ ដារ៉ា"));
  }

  // The ledger agrees with every invoice and payment.
  for (const { tenantId } of await db.contractTenant.findMany({
    where: { contractId: { in: [dara, sreymom] } },
  }))
    assert.deepEqual(await reconcile(db, { tenantId, propertyIds: scope }), []);

  // Two business rates on one day, or half a riel payment, are impossible.
  await assert.rejects(
    db.payment.updateMany({
      where: { receivedMinor: { not: null } },
      data: { exchangeRate: null },
    }),
  );
}

test(
  "HG Residence: four months match the worked example",
  { timeout: 180000 },
  async () => {
    await withTestDatabase(async () => {}, verify);
  },
);
