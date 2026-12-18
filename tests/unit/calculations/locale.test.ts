import { test } from "vitest";
import assert from "node:assert/strict";
import {
  toKhmerNumber,
  fromKhmerNumber,
} from "../../../src/shared/utils/khmer-number.ts";
import { billingMonth } from "../../../src/shared/utils/date.ts";
test("Khmer digit conversion preserves leading zeros, signs and separators", () => {
  const value = "A-012,345.6789";
  assert.equal(toKhmerNumber(value), "A-០១២,៣៤៥.៦៧៨៩");
  assert.equal(fromKhmerNumber(toKhmerNumber(value)), value);
});
test("billing month changes at midnight in Phnom Penh", () => {
  assert.equal(billingMonth(new Date("2026-12-31T16:59:59Z")), "2026-12");
  assert.equal(billingMonth(new Date("2026-12-31T17:00:00Z")), "2027-01");
});
