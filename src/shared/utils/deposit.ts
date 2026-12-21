import type { Currency } from "../types/currency.types.ts";

// Months of rent as an amount to show, "1.5" of "100" USD -> "150.00". Exact,
// rounded up to the smallest unit. Null when either is missing or not a number.
export function standardDeposit(
  rent: string,
  months: string | null,
  currency: Currency,
) {
  const scaled = (value: string, digits: number) => {
    const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
    if (!match || (match[2]?.length ?? 0) > digits) return null;
    return BigInt(match[1] + (match[2] ?? "").padEnd(digits, "0"));
  };
  const digits = currency === "USD" ? 2 : 0;
  const amount = scaled(rent, digits);
  const count = scaled(months ?? "", 2);
  if (!amount || !count) return null;
  const minor = (amount * count + 99n) / 100n;
  return digits
    ? `${minor / 100n}.${(minor % 100n).toString().padStart(2, "0")}`
    : minor.toString();
}
