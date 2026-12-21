"use client";
import { useTranslations } from "next-intl";
import type { Currency } from "@/shared/types/currency.types";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";

// Whole minor units of a typed amount. Anything incomplete counts as zero.
function toMinor(value: string, currency: Currency) {
  const digits = currency === "USD" ? 2 : 0;
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(
    fromKhmerNumber(value.trim()),
  );
  if (!match || (match[2] && !digits)) return 0n;
  return BigInt(match[1] + (match[2] ?? "").padEnd(digits, "0"));
}

// Shows what the form will do to monthly billing and the account ledger.
export function RegistrationSummary({
  currency,
  rent,
  fees,
  deposit,
  advance,
}: {
  currency: Currency;
  rent: string;
  fees: string[];
  deposit: string;
  advance: string;
}) {
  const t = useTranslations();
  const minor = (value: string) => toMinor(value, currency);
  const recurring = fees.reduce((sum, fee) => sum + minor(fee), 0n);
  const row = (label: string, value: bigint, strong = false) => (
    <div
      className={`flex justify-between gap-3 ${
        strong ? "border-t border-base-300 pt-2 font-semibold" : ""
      }`}
    >
      <dt className="khmer-safe">{label}</dt>
      <dd className="tabular-nums">
        {formatLedgerMoney(value.toString(), currency)}
      </dd>
    </div>
  );
  return (
    <aside
      aria-label={t("regSummary")}
      className="grid gap-6 rounded-xl border border-base-300 bg-base-200/50 p-4 text-sm sm:grid-cols-2 sm:p-6"
    >
      <div className="grid content-start gap-2">
        <h2 className="text-base khmer-safe">{t("regMonthly")}</h2>
        <dl className="grid gap-2">
          {row(t("regRent"), minor(rent))}
          {row(t("regFees"), recurring)}
          {row(t("regMonthlyTotal"), minor(rent) + recurring, true)}
        </dl>
        <p className="text-secondary-text khmer-safe">{t("regMonthlyNote")}</p>
      </div>
      <div className="grid content-start gap-2">
        <h2 className="text-base khmer-safe">{t("regToday")}</h2>
        <dl className="grid gap-2">
          {row(t("regDeposit"), minor(deposit))}
          {row(t("regAdvance"), minor(advance))}
          {row(t("regTodayTotal"), minor(deposit) + minor(advance), true)}
          {row(t("regOpening"), -minor(advance))}
        </dl>
        <p className="text-secondary-text khmer-safe">{t("regOpeningNote")}</p>
      </div>
    </aside>
  );
}
