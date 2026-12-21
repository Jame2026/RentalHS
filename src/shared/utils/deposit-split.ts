// How a held deposit is divided. The browser previews with the same functions
// the server settles with. Every amount is a BigInt in minor units.
export const settlementModes = ["apply", "refund", "forfeit", "split"] as const;
export type SettlementMode = (typeof settlementModes)[number];

export type DepositSplit = {
  applied: bigint;
  refunded: bigint;
  forfeited: bigint;
};

const smaller = (a: bigint, b: bigint) => (a < b ? a : b);

export function splitDeposit(
  mode: SettlementMode,
  held: bigint,
  owed: bigint,
  custom?: DepositSplit,
): DepositSplit {
  if (mode === "refund") return { applied: 0n, refunded: held, forfeited: 0n };
  if (mode === "forfeit") return { applied: 0n, refunded: 0n, forfeited: held };
  if (mode === "split")
    return custom ?? { applied: 0n, refunded: 0n, forfeited: 0n };
  const applied = smaller(held, owed);
  return { applied, refunded: held - applied, forfeited: 0n };
}

// Every part is zero or more, they use exactly what is held, and no more is
// applied than is owed.
export function splitFits(
  { applied, refunded, forfeited }: DepositSplit,
  held: bigint,
  owed: bigint,
) {
  return (
    applied >= 0n &&
    refunded >= 0n &&
    forfeited >= 0n &&
    applied + refunded + forfeited === held &&
    applied <= owed
  );
}

// Pays the invoices in the order given, oldest first.
export function payOldest<T extends { dueMinor: string }>(
  amount: bigint,
  invoices: readonly T[],
) {
  const paid: { invoice: T; amount: bigint }[] = [];
  let left = amount;
  for (const invoice of invoices) {
    if (left <= 0n) break;
    const part = smaller(left, BigInt(invoice.dueMinor));
    if (part > 0n) paid.push({ invoice, amount: part });
    left -= part;
  }
  return paid;
}
