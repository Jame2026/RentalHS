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
