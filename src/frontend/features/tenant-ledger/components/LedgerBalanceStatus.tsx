"use client";
import { useTranslations } from "next-intl";
import type { BalanceStatus } from "../types/tenant-ledger.types";

export const statusText: Record<BalanceStatus, string> = {
  outstanding: "text-error-text",
  settled: "text-success-text",
  credit: "text-info-text",
};

// Color always comes with words, so the status reads without color.
export function LedgerBalanceStatus({ status }: { status: BalanceStatus }) {
  const t = useTranslations();
  return (
    <span className={`text-xs font-semibold ${statusText[status]}`}>
      {t("ledgerStatus_" + status)}
    </span>
  );
}
