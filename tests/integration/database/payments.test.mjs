import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import { recordPaymentSchema } from "../../../src/shared/schemas/payment.schema.ts";
import { allocateAdvance } from "../../../src/backend/modules/billing/billing.generator.ts";
import { listPayments } from "../../../src/backend/modules/payments/payment.repository.ts";
import {
  PaymentError,
  recordPayment,
  voidPayment,
} from "../../../src/backend/modules/payments/payment.service.ts";

const day = (value) => new Date(`${value}T00:00:00Z`);

const adminActor = {
  userId: "default-owner",
  propertyIds: ["default"],
  voidPropertyIds: ["default"],
  organizationIds: ["org-default-owner"],
};

const staffActor = {
  userId: "default-owner",
  propertyIds: ["default"],
  voidPropertyIds: [],
  organizationIds: ["org-default-owner"],
};

async function seedLease(db, unit, suffix) {
  const room = await db.room.create({
    data: { unit, rent: "100.00", floorId: "default-floor" },
  });
  const tenant = await db.tenant.create({
    data: { name: `Tenant ${suffix}`, propertyId: "default" },
  });
  const contract = await db.contract.create({
    data: {
      roomId: room.id,
      status: "active",
      startDate: day("2026-01-01"),
      rent: "100.00",
      tenants: { create: { tenantId: tenant.id, isPrimary: true } },
    },
  });
  return { room, tenant, contract };
}

async function seedInvoice(db, contractId, number, totalUsd, dueDate, period = "2026-12-01") {
  return db.invoice.create({
    data: {
      contractId,
      organizationId: "org-default-owner",
      number,
      kind: "monthly",
      period: day(period),
      issueDate: day("2026-12-01"),
      dueDate: day(dueDate),
      currency: "USD",
      totalMinor: BigInt(Math.round(Number(totalUsd) * 100)),
      status: "issued",
      exchangeRate: "4000",
    },
  });
}

async function setRate(db, rate, effectiveDate = "2026-12-01") {
  await db.exchangeRate.upsert({
    where: {
      organizationId_base_quote_effectiveDate: {
        organizationId: "org-default-owner",
        base: "USD",
        quote: "KHR",
        effectiveDate: day(effectiveDate),
      },
    },
    update: { rate },
    create: {
      organizationId: "org-default-owner",
      base: "USD",
      quote: "KHR",
      rate,
      effectiveDate: day(effectiveDate),
    },
  });
}

test("payments end-to-end rules on isolated test database", async () => {
  await withTestDatabase(async (db) => {
    await setRate(db, "4000", "2026-12-01");

    // 1. Empty DB shows empty list and all stats = 0.00
    const empty = await listPayments(
      db,
      adminActor.propertyIds,
      adminActor.organizationIds,
      { page: 1 },
      true,
      true,
    );
    assert.equal(empty.rows.length, 0);
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.stats, {
      receivedThisMonthUsd: "0.00",
      receivedTodayUsd: "0.00",
      stillToCollectUsd: "0.00",
      advancePaymentsHeldUsd: "0.00",
    });

    // 5. KHQR without reference number is rejected by schema
    const badKhqr = recordPaymentSchema.safeParse({
      requestKey: "req-bad-khqr-01",
      tenantId: "t1",
      methods: [{ method: "khqr", currency: "USD", amount: "50" }],
      allocations: [],
    });
    assert.equal(badKhqr.success, false);

    // 2. Invoice $94 paid with $100 -> invoice paid, $6 advance
    const leaseA = await seedLease(db, "P-101", "A");
    const invA = await seedInvoice(db, leaseA.contract.id, "INV-A1", "94.00", "2026-12-20");
    const res2 = await recordPayment(db, adminActor, {
      requestKey: "req-test-02-unique",
      tenantId: leaseA.tenant.id,
      contractId: leaseA.contract.id,
      methods: [{ method: "cash", currency: "USD", amount: "100.00" }],
      allocations: [
        {
          useType: "invoice",
          targetId: invA.id,
          amountUsd: "94.00",
          expectedBalanceUsd: "94.00",
        },
      ],
    });
    assert.equal(res2.duplicate, false);
    assert.equal(res2.payment.totalUsd, "100.00");
    const invAAfter = await db.invoice.findUniqueOrThrow({ where: { id: invA.id } });
    assert.equal(invAAfter.status, "paid");
    const advA = res2.payment.allocations.find((a) => a.useType === "advance_payment");
    assert.equal(advA?.amountUsd, "6.00");

    // 7. Sending the same request twice saves only one payment
    const res2Dup = await recordPayment(db, adminActor, {
      requestKey: "req-test-02-unique",
      tenantId: leaseA.tenant.id,
      contractId: leaseA.contract.id,
      methods: [{ method: "cash", currency: "USD", amount: "100.00" }],
      allocations: [
        {
          useType: "invoice",
          targetId: invA.id,
          amountUsd: "94.00",
          expectedBalanceUsd: "94.00",
        },
      ],
    });
    assert.equal(res2Dup.duplicate, true);
    assert.equal(res2Dup.payment.id, res2.payment.id);
    assert.equal(res2Dup.payment.receiptNo, res2.payment.receiptNo);

    // 10. Voiding is blocked when its advance payment was already consumed
    const invA2 = await seedInvoice(
      db,
      leaseA.contract.id,
      "INV-A2",
      "50.00",
      "2027-01-20",
      "2027-01-01",
    );
    await db.$transaction((tx) =>
      allocateAdvance(tx, invA2.id, leaseA.contract.id, "USD", 5000n),
    );
    await assert.rejects(
      () =>
        voidPayment(db, adminActor, res2.payment.id, {
          reason: "Test blocked void",
        }),
      (err) => {
        assert.ok(err instanceof PaymentError);
        assert.equal(err.code, "CONFLICT");
        assert.match(err.message, /INV-A2/);
        return true;
      },
    );

    // 3. $50 + 176,000៛ at 4,000៛ fully pays a $94 invoice
    const leaseB = await seedLease(db, "P-102", "B");
    const invB = await seedInvoice(db, leaseB.contract.id, "INV-B1", "94.00", "2026-12-20");
    const res3 = await recordPayment(db, adminActor, {
      requestKey: "req-test-03-unique",
      tenantId: leaseB.tenant.id,
      contractId: leaseB.contract.id,
      methods: [
        { method: "cash", currency: "USD", amount: "50.00" },
        { method: "cash", currency: "KHR", amount: "176000" },
      ],
      allocations: [
        {
          useType: "invoice",
          targetId: invB.id,
          amountUsd: "94.00",
          expectedBalanceUsd: "94.00",
        },
      ],
    });
    assert.equal(res3.payment.totalUsd, "94.00");
    assert.equal(res3.payment.totalKhr, "376000");
    assert.equal(res3.payment.exchangeRate, "4000");
    assert.equal(
      (await db.invoice.findUniqueOrThrow({ where: { id: invB.id } })).status,
      "paid",
    );

    // 11. Changing the exchange rate does not change old payments
    await setRate(db, "4200", "2026-12-30");
    const afterRateChange = await listPayments(
      db,
      adminActor.propertyIds,
      adminActor.organizationIds,
      { page: 1 },
      true,
      true,
    );
    const oldB = afterRateChange.rows.find((r) => r.id === res3.payment.id);
    assert.equal(oldB?.totalUsd, "94.00");
    assert.equal(oldB?.totalKhr, "376000");
    assert.equal(oldB?.exchangeRate, "4000");

    // 12. Staff cannot void even by calling voidPayment directly
    await assert.rejects(
      () => voidPayment(db, staffActor, res3.payment.id, { reason: "No permission" }),
      (err) => err instanceof PaymentError && err.code === "FORBIDDEN",
    );

    // 9. Voiding restores balances and keeps receipt number
    const voidedB = await voidPayment(db, adminActor, res3.payment.id, {
      reason: "Entered wrong amount",
    });
    assert.equal(voidedB.status, "voided");
    assert.equal(voidedB.receiptNo, res3.payment.receiptNo);
    assert.equal(
      (await db.invoice.findUniqueOrThrow({ where: { id: invB.id } })).status,
      "issued",
    );

    // 4. Invoices of $60 (older) and $156, paid with $100: $60 and $40
    const leaseC = await seedLease(db, "P-103", "C");
    const invCOld = await seedInvoice(
      db,
      leaseC.contract.id,
      "INV-C1",
      "60.00",
      "2026-11-15",
      "2026-11-01",
    );
    const invCNew = await seedInvoice(
      db,
      leaseC.contract.id,
      "INV-C2",
      "156.00",
      "2026-12-15",
      "2026-12-01",
    );

    // 6. Split larger than owed is rejected by the server
    await assert.rejects(
      () =>
        recordPayment(db, adminActor, {
          requestKey: "req-test-06-over",
          tenantId: leaseC.tenant.id,
          contractId: leaseC.contract.id,
          methods: [{ method: "cash", currency: "USD", amount: "100.00" }],
          allocations: [
            { useType: "invoice", targetId: invCOld.id, amountUsd: "70.00" },
          ],
        }),
      (err) => err instanceof PaymentError && err.code === "INVALID_INPUT",
    );

    const res4 = await recordPayment(db, adminActor, {
      requestKey: "req-test-04-unique",
      tenantId: leaseC.tenant.id,
      contractId: leaseC.contract.id,
      methods: [{ method: "cash", currency: "USD", amount: "100.00" }],
      allocations: [
        {
          useType: "invoice",
          targetId: invCOld.id,
          amountUsd: "60.00",
          expectedBalanceUsd: "60.00",
        },
        {
          useType: "invoice",
          targetId: invCNew.id,
          amountUsd: "40.00",
          expectedBalanceUsd: "156.00",
        },
      ],
    });
    assert.equal(res4.payment.allocations.length, 2);
    assert.equal(
      (await db.invoice.findUniqueOrThrow({ where: { id: invCOld.id } })).status,
      "paid",
    );
    assert.equal(
      (await db.invoice.findUniqueOrThrow({ where: { id: invCNew.id } })).status,
      "issued",
    );

    // 8. Two staff paying the same invoice at the same time cannot overpay it
    const leaseD = await seedLease(db, "P-104", "D");
    const invD = await seedInvoice(db, leaseD.contract.id, "INV-D1", "80.00", "2026-12-20");
    const results = await Promise.allSettled([
      recordPayment(db, adminActor, {
        requestKey: "req-test-08-race-1",
        tenantId: leaseD.tenant.id,
        contractId: leaseD.contract.id,
        methods: [{ method: "cash", currency: "USD", amount: "80.00" }],
        allocations: [
          {
            useType: "invoice",
            targetId: invD.id,
            amountUsd: "80.00",
            expectedBalanceUsd: "80.00",
          },
        ],
      }),
      recordPayment(db, adminActor, {
        requestKey: "req-test-08-race-2",
        tenantId: leaseD.tenant.id,
        contractId: leaseD.contract.id,
        methods: [{ method: "cash", currency: "USD", amount: "80.00" }],
        allocations: [
          {
            useType: "invoice",
            targetId: invD.id,
            amountUsd: "80.00",
            expectedBalanceUsd: "80.00",
          },
        ],
      }),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
  }, async () => {});
});
