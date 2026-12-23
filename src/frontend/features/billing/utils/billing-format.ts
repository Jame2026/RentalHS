import type { Currency } from "@/shared/types/currency.types";
import type {
  MoneyByCurrency,
  UtilityCharge,
} from "@/shared/types/billing.types";
import { formatMoney } from "@/frontend/utils/format-currency";

const digits: Record<Currency, number> = { USD: 2, KHR: 0 };

// Display only: amounts stay BigInt strings everywhere else.
export function formatMinor(minor: string | bigint, currency: Currency) {
  return formatMoney(Number(minor) / 10 ** digits[currency], currency);
}

// "$1,200.00 + 50,000៛"; a single currency shows alone, none shows $0.00.
export function formatByCurrency(money: MoneyByCurrency) {
  const parts = (["USD", "KHR"] as const)
    .filter((currency) => money[currency] && money[currency] !== "0")
    .map((currency) => formatMinor(money[currency]!, currency));
  return parts.length ? parts : [formatMinor("0", "USD")];
}

export function addMoney(
  into: Partial<Record<Currency, bigint>>,
  currency: Currency,
  minor: string | bigint,
) {
  into[currency] = (into[currency] ?? 0n) + BigInt(minor);
  return into;
}

export function toMoney(
  totals: Partial<Record<Currency, bigint>>,
): MoneyByCurrency {
  return Object.fromEntries(
    Object.entries(totals).map(([currency, minor]) => [
      currency,
      minor.toString(),
    ]),
  );
}

// Flat water shows how many people or rooms are charged.
export function formatUsage(
  usage: string,
  unit: UtilityCharge["unit"],
  t: (key: string, values: { count: string }) => string,
) {
  if (unit === "person" || unit === "room")
    return t("usage_" + unit, { count: usage });
  const [whole, fraction] = usage.split(".");
  const grouped = Number(whole).toLocaleString("en-US");
  return `${grouped}${fraction ? "." + fraction : ""} ${unit === "m3" ? "m³" : unit}`;
}

// Month names come from the message files so the server and every browser
// render the same text in Khmer and English.
export function periodLabel(period: string, t: (key: string) => string) {
  const [year, month] = period.split("-");
  return `${t("billingMonth" + month)} ${year}`;
}
