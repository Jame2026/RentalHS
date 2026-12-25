import type { Currency } from "@/shared/types/currency.types";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";

// The currency a fee or rate is typed in. A saved amount keeps its own, so
// changing language never changes its value. A new one is in riel in Khmer.
export const termCurrency = (
  saved: { value: string; currency: Currency } | null,
  contractCurrency: Currency,
  locale: string,
): Currency =>
  saved && /[1-9]/.test(saved.value)
    ? saved.currency
    : locale === "km"
      ? "KHR"
      : contractCurrency;

// A unit price, or empty. A riel rate below 1 is a dollar rate typed by mistake.
export const validRate = (value: string, currency: Currency) =>
  (currency === "KHR"
    ? /^(0|[1-9]\d{0,8}(\.\d{1,6})?)?$/
    : /^(\d{1,9}(\.\d{1,6})?)?$/
  ).test(fromKhmerNumber(value.trim()));
