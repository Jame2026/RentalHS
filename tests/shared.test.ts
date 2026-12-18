import test from "node:test";
import assert from "node:assert/strict";
import {
  toKhmerNumber,
  fromKhmerNumber,
} from "../src/shared/utils/khmer-number.ts";
import { billingMonth } from "../src/shared/utils/date.ts";
import { paginationSchema } from "../src/shared/utils/validation.ts";
import { roomStatus } from "../src/shared/constants/statuses.ts";
import { authSchema } from "../src/shared/schemas/auth.schema.ts";
import { propertySchema } from "../src/shared/schemas/property.schema.ts";
import { contractSchema } from "../src/shared/schemas/contract.schema.ts";
import { utilitySchema } from "../src/shared/schemas/utility.schema.ts";
import { paymentSchema } from "../src/shared/schemas/payment.schema.ts";
import {
  demoInvoiceSchema,
  invoiceSchema,
} from "../src/shared/schemas/invoice.schema.ts";
import {
  tenantAssignmentSchema,
  tenantRemovalSchema,
} from "../src/shared/schemas/tenant.schema.ts";

test("Khmer digit conversion preserves leading zeros, signs and separators", () => {
  const value = "A-012,345.6789";
  assert.equal(toKhmerNumber(value), "A-០១២,៣៤៥.៦៧៨៩");
  assert.equal(fromKhmerNumber(toKhmerNumber(value)), value);
});
test("billing month changes at midnight in Phnom Penh", () => {
  assert.equal(billingMonth(new Date("2026-12-31T16:59:59Z")), "2026-12");
  assert.equal(billingMonth(new Date("2026-12-31T17:00:00Z")), "2027-01");
});
test("pagination defaults and bounds", () => {
  assert.deepEqual(paginationSchema.parse({}), { page: 1, size: 25 });
  assert.deepEqual(paginationSchema.parse({ page: "3", size: "50" }), {
    page: 3,
    size: 50,
  });
  assert.equal(paginationSchema.safeParse({ size: 101 }).success, false);
});
test("GitHub account validation strips unrelated provider fields", () => {
  const account = { provider: "github", providerAccountId: "123" };
  assert.deepEqual(authSchema.parse({ ...account, extra: true }), account);
  assert.equal(
    authSchema.safeParse({ ...account, provider: "other" }).success,
    false,
  );
  assert.equal(authSchema.safeParse(null).success, false);
});
test("tenant and invoice requests distinguish assignments from vacancies", () => {
  assert.equal(roomStatus(""), "vacant");
  assert.equal(roomStatus("Dara"), "occupied");
  assert.equal(
    tenantAssignmentSchema.parse({ id: "1", tenant: " Dara " }).tenant,
    "Dara",
  );
  assert.equal(tenantRemovalSchema.safeParse({ previous: " " }).success, false);
  const row = { unit: "101", tenant: "Dara", rent: 300 };
  assert.equal(demoInvoiceSchema.safeParse(row).success, true);
  assert.equal(
    demoInvoiceSchema.safeParse({ ...row, tenant: "" }).success,
    false,
  );
  assert.equal(invoiceSchema.safeParse(row).success, false);
  assert.deepEqual(invoiceSchema.parse({ ...row, id: "1" }), { id: "1" });
});
test("properties require a name and contract dates are ordered", () => {
  assert.equal(propertySchema.safeParse({ name: " " }).success, false);
  const contract = {
    roomId: "1",
    tenantId: "1",
    status: "active",
    startDate: "2026-03-01",
  };
  assert.ok(contractSchema.safeParse(contract).success);
  for (const endDate of ["2026-02-28", "2026-02-30"]) {
    assert.equal(
      contractSchema.safeParse({ ...contract, endDate }).success,
      false,
    );
  }
});
test("meter readings cannot decrease", () => {
  const data = {
    roomId: "1",
    utility: "water",
    readingDate: "2026-12-01",
    previousReading: 3,
    currentReading: 5,
  };
  assert.ok(utilitySchema.safeParse(data).success);
  assert.equal(
    utilitySchema.safeParse({ ...data, currentReading: 2 }).success,
    false,
  );
});
test("payment records validate amount, currency and status", () => {
  const payment = {
    invoiceId: "a",
    amount: 25,
    currency: "USD",
    status: "paid",
  };
  assert.ok(paymentSchema.safeParse(payment).success);
  assert.ok(paymentSchema.safeParse({ ...payment, currency: "KHR" }).success);
  for (const invalid of [
    { amount: 0 },
    { currency: "invalid" },
    { status: "unknown" },
  ]) {
    assert.equal(
      paymentSchema.safeParse({ ...payment, ...invalid }).success,
      false,
    );
  }
});
