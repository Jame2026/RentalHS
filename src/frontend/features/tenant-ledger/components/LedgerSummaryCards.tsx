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
  outstanding: "bg-tint-error text-error-text",
  settled: "bg-tint-success text-success-text",
  credit: "bg-tint-info text-info-text",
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
        iconClass="bg-tint-info text-info-text"
        label={t("ledgerTotalDebits")}
        value={money(totals?.debitMinor ?? "0")}
        note={muted(t("ledgerInRange"))}
        loading={loading || !totals}
      />
      <LedgerSummaryCard
        icon={BanknotesIcon}
        iconClass="bg-tint-success text-success-text"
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
