"use client";
import { useTranslations } from "next-intl";
import type { DisplayStatus } from "../types/billing.types";

// Colors from the billing specification, with dark text for contrast.
const styles: Record<DisplayStatus, { key: string; className: string }> = {
  unbilled: {
    key: "billingStatusUnbilled",
    className: "bg-[#FEF3C7] text-amber-800",
  },
  billed: {
    key: "billingStatusBilled",
    className: "bg-[#DCFCE7] text-green-800",
  },
  processing: {
    key: "billingStatusProcessing",
    className: "bg-[#DBEAFE] text-blue-800",
  },
  missingReadings: {
    key: "billingStatusMissingReadings",
    className: "bg-[#FEE2E2] text-red-800",
  },
  incomplete: {
    key: "billingStatusIncomplete",
    className: "bg-[#F1F5F9] text-slate-600",
  },
};

export function BillingStatusBadge({ status }: { status: DisplayStatus }) {
  const t = useTranslations();
  const style = styles[status];
  return (
    <span
      className={`badge badge-sm h-auto min-h-5 whitespace-nowrap border-0 font-semibold ${style.className}`}
    >
      {status === "processing" && (
        <span aria-hidden="true" className="loading loading-spinner size-3" />
      )}
      {t(style.key)}
    </span>
  );
}
