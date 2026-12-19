import { defaultCurrency } from "@/shared/constants/currencies";
import type { Currency } from "@/shared/types/currency.types";
import { formatNumber } from "./format-number";

export function formatCurrency(
  amount: number,
  locale = "en",
  currency: Currency = defaultCurrency,
) {
  // Node and Chromium place the USD symbol differently for Khmer.
  if (locale === "km" && currency === "USD") {
    return formatNumber(amount, "en-US", { maximumFractionDigits: 2 }) + "$";
  }
  return formatNumber(amount, locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
  });
}

// Financial amounts: USD keeps cents, KHR has no minor unit in daily use.
// Formatting uses en-US digits in both locales so amounts render identically
// on the server and in the browser.
export function formatMoney(
  amount: number,
  currency: Currency = defaultCurrency,
  { compact = false }: { compact?: boolean } = {},
) {
  const digits = currency === "USD" && !compact ? 2 : 0;
  const value = formatNumber(amount, "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: compact ? 1 : digits,
    notation: compact ? "compact" : "standard",
  });
  return currency === "USD" ? "$" + value : value + "៛";
}
