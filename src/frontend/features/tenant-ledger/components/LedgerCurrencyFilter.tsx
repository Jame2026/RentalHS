"use client";
import { useTranslations } from "next-intl";
import type { Currency } from "@/shared/types/currency.types";

// Shown only when the tenant has entries in more than one currency; USD and
// KHR balances are never added together.
export function LedgerCurrencyFilter({
  currencies,
  value,
  onChange,
}: {
  currencies: Currency[];
  value: Currency;
  onChange: (currency: Currency) => void;
}) {
  const t = useTranslations();
  if (currencies.length < 2) return null;
  return (
    <div role="group" aria-label={t("ledgerCurrency")} className="join">
      {currencies.map((currency) => (
        <button
          key={currency}
          type="button"
          aria-pressed={currency === value}
          className={`btn join-item btn-sm h-10 min-h-10 ${currency === value ? "btn-primary" : "border-base-300 bg-base-100"}`}
          onClick={() => onChange(currency)}
        >
          {currency === "USD" ? "USD ($)" : "KHR (៛)"}
        </button>
      ))}
    </div>
  );
}
