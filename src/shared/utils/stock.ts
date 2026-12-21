import type { Currency } from "../types/currency.types.ts";

// Exact stock arithmetic on decimal strings and BigInt minor units. No floats.
const moneyDigits = { USD: 2, KHR: 0 } as const;
const quantityDigits = 3;
const averageDigits = 8;

// "1.5" with 3 digits -> 1500n. Extra decimals must already be refused.
function scaled(value: string, digits: number) {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  const units = BigInt(whole + fraction.padEnd(digits, "0").slice(0, digits));
  return negative ? -units : units;
}
function unscaled(units: bigint, digits: number) {
  const absolute = (units < 0n ? -units : units)
    .toString()
    .padStart(digits + 1, "0");
  const cut = absolute.length - digits;
  const fraction = absolute.slice(cut).replace(/0+$/, "");
  return (
    (units < 0n ? "-" : "") +
    absolute.slice(0, cut) +
    (fraction ? "." + fraction : "")
  );
}
// Half up, for amounts of 0 or more.
const divide = (value: bigint, by: bigint) => (value * 2n + by) / (by * 2n);
const power = (digits: number) => 10n ** BigInt(digits);

export const plainQuantity = (value: string) =>
  unscaled(scaled(value, quantityDigits), quantityDigits);
export const compareQuantity = (a: string, b: string) => {
  const difference = scaled(a, quantityDigits) - scaled(b, quantityDigits);
  return difference > 0n ? 1 : difference < 0n ? -1 : 0;
};
export const subtractQuantity = (a: string, b: string) =>
  unscaled(
    scaled(a, quantityDigits) - scaled(b, quantityDigits),
    quantityDigits,
  );

// A typed total in minor units. Null for riel with decimals or too many digits.
export function typedTotal(value: string, currency: Currency) {
  const digits = moneyDigits[currency];
  return (value.split(".")[1]?.length ?? 0) > digits
    ? null
    : scaled(value, digits);
}
// Quantity times unit cost, rounded once to the smallest unit of money.
export const purchaseTotal = (
  quantity: string,
  unitCost: string,
  currency: Currency,
) =>
  divide(
    scaled(quantity, quantityDigits) *
      scaled(unitCost, 6) *
      power(moneyDigits[currency]),
    power(quantityDigits + 6),
  );
// The unit cost of a total, to 6 decimals. For display and records; the total
// is what counts.
export const unitFromTotal = (
  quantity: string,
  totalMinor: bigint,
  currency: Currency,
) =>
  unscaled(
    divide(
      totalMinor * power(quantityDigits + 6),
      scaled(quantity, quantityDigits) * power(moneyDigits[currency]),
    ),
    6,
  );
export const minorToDecimal = (minor: bigint, currency: Currency) =>
  unscaled(minor, moneyDigits[currency]);
export const averageToUnit = (averageMinor: string, currency: Currency) =>
  unscaled(
    divide(
      scaled(averageMinor, averageDigits) * power(6),
      power(averageDigits + moneyDigits[currency]),
    ),
    6,
  );
export const roundedAverage = (averageMinor: string) =>
  divide(scaled(averageMinor, averageDigits), power(averageDigits));

// The cost of a quantity at the average. Taking everything takes the whole
// value, so nothing is left at 0 stock, and no usage takes more than there is.
export function costAtAverage(
  quantity: string,
  stock: { quantity: string; averageMinor: string; valueMinor: bigint },
  out: boolean,
) {
  if (out && compareQuantity(quantity, stock.quantity) >= 0)
    return stock.valueMinor;
  const cost = divide(
    scaled(quantity, quantityDigits) *
      scaled(stock.averageMinor, averageDigits),
    power(quantityDigits + averageDigits),
  );
  return out && cost > stock.valueMinor ? stock.valueMinor : cost;
}

// "1234.5" -> "1,234.5"
export function formatStock(value: string) {
  const [whole, fraction] = plainQuantity(value).split(".");
  const sign = whole.startsWith("-") ? "-" : "";
  return (
    sign +
    BigInt(whole.replace("-", "")).toLocaleString("en-US") +
    (fraction ? "." + fraction : "")
  );
}
