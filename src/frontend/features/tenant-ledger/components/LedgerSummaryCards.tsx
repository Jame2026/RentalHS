"use client";
import { useTranslations } from "next-intl";
import {
  BanknotesIcon,
  BookOpenIcon,
  DocumentTextIcon,
} from "@/frontend/lib/icons";
import type { LedgerTotals } from "../types/tenant-ledger.types";
import { formatLedgerMoney } from "../utils/ledger-format";
import { LedgerBalanceStatus } from "./LedgerBalanceStatus";
import { LedgerSummaryCard } from "./LedgerSummaryCard";

const endingIcon = {
  outstanding: "bg-red-50 text-red-600",
  settled: "bg-tint-success text-emerald-600",
  credit: "bg-blue-50 text-blue-600",
} as const;

export function LedgerSummaryCards({
  totals,
  loading,
}: {
  totals?: LedgerTotals;
  loading: boolean;
}) {
  const t = useTranslations();
  const money = (minor: string) =>
    totals ? formatLedgerMoney(minor, totals.currency) : "";
  const muted = (text: string) => (
    <span className="text-xs text-secondary-text">{text}</span>
  );
  return (
    <section
      aria-label={t("ledgerTitle")}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <LedgerSummaryCard
        icon={DocumentTextIcon}
        iconClass="bg-tint-info text-sky-600"
        label={t("ledgerTotalDebits")}
        value={money(totals?.debitMinor ?? "0")}
        note={muted(t("ledgerInRange"))}
        loading={loading || !totals}
      />
      <LedgerSummaryCard
        icon={BanknotesIcon}
        iconClass="bg-tint-success text-emerald-600"
        label={t("ledgerTotalCredits")}
        value={money(totals?.creditMinor ?? "0")}
        note={
          totals && totals.depositHeldMinor !== "0"
            ? muted(
                `${t("ledgerDepositHeld")}: ${money(totals.depositHeldMinor)}`,
              )
            : muted(t("ledgerInRange"))
        }
        loading={loading || !totals}
      />
      <LedgerSummaryCard
        icon={BookOpenIcon}
        iconClass={endingIcon[totals?.status ?? "settled"]}
        label={t("ledgerEndingBalance")}
        value={money(totals?.endingMinor ?? "0")}
        note={totals && <LedgerBalanceStatus status={totals.status} />}
        loading={loading || !totals}
      />
    </section>
  );
}
