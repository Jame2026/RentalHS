import type {
  DepositStatus,
  DepositTransactionType,
} from "../../../shared/types/deposit.types.ts";

// Every amount is a BigInt in minor units.
export type Movement = {
  type: DepositTransactionType;
  amountMinor: bigint;
  reversalOfId: string | null;
};

export type DepositTotals = Record<DepositTransactionType, bigint> & {
  remaining: bigint;
};

// Totals per type net of reversals, and what is still held.
export function depositTotals(
  amount: bigint,
  movements: readonly Movement[],
): DepositTotals {
  const totals = { applied: 0n, refunded: 0n, forfeited: 0n, voided: 0n };
  for (const { type, amountMinor, reversalOfId } of movements)
    totals[type] += reversalOfId ? -amountMinor : amountMinor;
  const { applied, refunded, forfeited, voided } = totals;
  return {
    ...totals,
    remaining: amount - applied - refunded - forfeited - voided,
  };
}

export function depositStatus(
  amount: bigint,
  { voided, remaining }: Pick<DepositTotals, "voided" | "remaining">,
): DepositStatus {
  if (voided > 0n) return "voided";
  if (remaining === 0n) return "settled";
  return remaining === amount ? "held" : "partially_settled";
}
