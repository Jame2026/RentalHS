"use client";
import { useTranslations } from "next-intl";
import {
  BanknotesIcon,
  DocumentCurrencyDollarIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
} from "@/frontend/lib/icons";
import type { BillingSummary } from "../types/billing.types";
import { formatByCurrency } from "../utils/billing-format";
import { BillingSummaryCard } from "./BillingSummaryCard";

// Totals stay per currency: USD and KHR are never added without a rate.
export function BillingSummaryCards({
  summary,
  loading,
}: {
  summary?: BillingSummary;
  loading: boolean;
}) {
  const t = useTranslations();
  const money = (key: "billed" | "collected" | "outstanding") =>
    formatByCurrency(summary?.[key] ?? {});
  return (
    <section
      aria-label={t("billingSummaryLabel")}
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <BillingSummaryCard
        icon={DocumentTextIcon}
        tone="primary"
        label={t("billingInvoicesIssued")}
        values={[String(summary?.invoicesIssued ?? 0)]}
        loading={loading}
      />
      <BillingSummaryCard
        icon={DocumentCurrencyDollarIcon}
        tone="info"
        label={t("billingTotalBilled")}
        values={money("billed")}
        loading={loading}
      />
      <BillingSummaryCard
        icon={BanknotesIcon}
        tone="success"
        label={t("billingCollected")}
        values={money("collected")}
        loading={loading}
      />
      <BillingSummaryCard
        icon={ExclamationTriangleIcon}
        tone="error"
        label={t("billingOutstanding")}
        values={money("outstanding")}
        loading={loading}
      />
    </section>
  );
}
