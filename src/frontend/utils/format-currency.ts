import { formatNumber } from "./format-number";
export function formatCurrency(
  amount: number,
  locale = "en",
  currency = "USD",
) {
  return formatNumber(amount, locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
  });
}
