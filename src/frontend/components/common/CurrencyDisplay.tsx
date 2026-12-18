import { useLocale } from "next-intl";
import { formatCurrency } from "../../utils/format-currency";
export function CurrencyDisplay({ amount }: { amount: number }) {
  return <>{formatCurrency(amount, useLocale())}</>;
}
