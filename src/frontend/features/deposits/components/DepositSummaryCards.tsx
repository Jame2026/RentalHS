"use client";
import { useTranslations } from "next-intl";
import type { DepositSummary } from "@/shared/types/deposit.types";
import { BillingSummaryCard } from "@/frontend/features/billing/components/BillingSummaryCard";
import { formatByCurrency } from "@/frontend/features/billing/utils/billing-format";
import {
  BanknotesIcon,
  DocumentTextIcon,
  NoSymbolIcon,
  ShieldCheckIcon,
} from "@/frontend/lib/icons";

const cards = [
  ["held", ShieldCheckIcon, "primary"],
  ["applied", DocumentTextIcon, "info"],
  ["refunded", BanknotesIcon, "success"],
  ["forfeited", NoSymbolIcon, "error"],
] as const;

// Every deposit counts, whatever the table shows. USD and KHR stay apart.
export function DepositSummaryCards({ summary }: { summary: DepositSummary }) {
  const t = useTranslations();
  return (
    <section
      aria-label={t("depSummary")}
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map(([key, icon, tone]) => (
        <BillingSummaryCard
          key={key}
          icon={icon}
          tone={tone}
          label={t("depCard_" + key)}
          values={formatByCurrency(summary[key])}
        />
      ))}
    </section>
  );
}
