import type { CheckoutLine } from "@/shared/types/contract.types";
import type { Currency } from "@/shared/types/currency.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import type { SummaryRow } from "./FormParts";

// The lines of a last invoice: usage as one amount, then rent for the days
// stayed, fees and anything else that is owed.
export function billRows(
  lines: CheckoutLine[],
  currency: Currency,
  t: (key: string) => string,
): SummaryRow[] {
  const isUsage = ({ kind }: CheckoutLine) =>
    kind === "electricity" || kind === "water";
  const sum = (list: CheckoutLine[]) =>
    list.reduce((total, line) => total + BigInt(line.amountMinor), 0n);
  const money = (minor: bigint) => formatLedgerMoney(minor, currency);
  // Two charges may carry the same name, and each row needs its own.
  const others = new Map<string, bigint>();
  for (const line of lines.filter((row) => !isUsage(row))) {
    const label = line.kind === "rent" ? t("conLine_rent") : line.description;
    others.set(label, (others.get(label) ?? 0n) + BigInt(line.amountMinor));
  }
  return [
    ...[...others].map(([label, minor]): SummaryRow => [label, money(minor)]),
    [t("asnUsage"), money(sum(lines.filter(isUsage)))],
  ];
}
