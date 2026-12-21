"use client";
import { useTranslations } from "next-intl";
import type { InventorySummary } from "@/shared/types/inventory.types";
import { BillingSummaryCard } from "@/frontend/features/billing/components/BillingSummaryCard";
import { formatMinor } from "@/frontend/features/billing/utils/billing-format";
import {
  ArchiveBoxIcon,
  BanknotesIcon,
  ExclamationTriangleIcon,
} from "@/frontend/lib/icons";

// Covers every active item regardless of filters. Never adds different currencies together.
export function InventorySummaryCards({
  summary,
}: {
  summary: InventorySummary;
}) {
  const t = useTranslations();
  const valueLines =
    summary.values === null
      ? [t("invNoCostAccess")]
      : summary.values.length
        ? summary.values.map((entry) =>
            formatMinor(entry.totalMinor, entry.currency),
          )
        : [formatMinor("0", "USD")];

  return (
    <section
      aria-label={t("invSummary")}
      className="grid gap-4 sm:grid-cols-3"
    >
      <BillingSummaryCard
        icon={ArchiveBoxIcon}
        tone="primary"
        label={t("invCardItems")}
        values={[summary.items.toLocaleString("en-US")]}
      />
      <BillingSummaryCard
        icon={BanknotesIcon}
        tone="success"
        label={t("invCardValue")}
        values={valueLines}
      />
      <BillingSummaryCard
        icon={ExclamationTriangleIcon}
        tone="warning"
        label={t("invCardLow")}
        values={[summary.low.toLocaleString("en-US")]}
      />
    </section>
  );
}
