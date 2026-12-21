import { expect, it } from "vitest";
import {
  depositStatus,
  depositTotals,
  type Movement,
} from "./deposit.calculator";

const move = (
  type: Movement["type"],
  amountMinor: bigint,
  reversalOfId: string | null = null,
): Movement => ({ type, amountMinor, reversalOfId });
const statusOf = (movements: Movement[]) =>
  depositStatus(10000n, depositTotals(10000n, movements));

it("nets reversals out of each total", () => {
  expect(
    depositTotals(10000n, [
      move("applied", 3000n),
      move("refunded", 2000n),
      move("forfeited", 1500n),
      move("applied", 3000n, "first"),
    ]),
  ).toEqual({
    applied: 0n,
    refunded: 2000n,
    forfeited: 1500n,
    voided: 0n,
    remaining: 6500n,
  });
});

it("derives the status from what is left", () => {
  expect(statusOf([])).toBe("held");
  expect(statusOf([move("refunded", 1n)])).toBe("partially_settled");
  expect(statusOf([move("refunded", 1n), move("refunded", 1n, "a")])).toBe(
    "held",
  );
  expect(statusOf([move("applied", 4000n), move("forfeited", 6000n)])).toBe(
    "settled",
  );
  expect(statusOf([move("voided", 10000n)])).toBe("voided");
});
