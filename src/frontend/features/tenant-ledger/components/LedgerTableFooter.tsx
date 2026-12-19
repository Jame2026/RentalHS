"use client";
import { useTranslations } from "next-intl";
import type { LedgerTotals } from "../types/tenant-ledger.types";
import { formatLedgerMoney } from "../utils/ledger-format";
import { LedgerBalanceStatus } from "./LedgerBalanceStatus";

// Totals cover every matching entry, not only the visible page.
export function LedgerTableFooter({ totals }: { totals: LedgerTotals }) {
  const t = useTranslations();
  const money = (minor: string) => formatLedgerMoney(minor, totals.currency);
  const items = [
    [t("ledgerOpeningBalance"), money(totals.openingMinor)],
    [t("ledgerTotalDebits"), money(totals.debitMinor)],
    [t("ledgerTotalCredits"), money(totals.creditMinor)],
    [t("ledgerEndingBalance"), money(totals.endingMinor)],
    [t("ledgerTotalTransactions"), totals.count.toLocaleString("en-US")],
  ];
  return (
    <div className="border-t border-base-300 bg-slate-50 px-4 py-3 dark:bg-base-200">
      <p className="sr-only">{t("ledgerFooterTotals")}</p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
        {items.map(([label, value]) => (
          <div key={label} className="grid">
            <dt className="text-xs text-secondary-text khmer-safe">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-1 text-right">
        <LedgerBalanceStatus status={totals.status} />
      </div>
    </div>
  );
}
