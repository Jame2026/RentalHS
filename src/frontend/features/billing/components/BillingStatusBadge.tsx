"use client";
import { useTranslations } from "next-intl";
import { pill } from "@/frontend/components/ui/Badge";
import type { DisplayStatus } from "../types/billing.types";

// Colors from the billing specification, with dark text for contrast.
const styles: Record<DisplayStatus, { key: string; className: string }> = {
  unbilled: {
    key: "billingStatusUnbilled",
    className: "bg-tint-warning text-warning-text",
  },
  billed: {
    key: "billingStatusBilled",
    className: "bg-tint-success text-success-text",
  },
  processing: {
    key: "billingStatusProcessing",
    className: "bg-tint-info text-info-text",
  },
  missingReadings: {
    key: "billingStatusMissingReadings",
    className: "bg-tint-error text-error-text",
  },
  incomplete: {
    key: "billingStatusIncomplete",
    className: "bg-base-200 text-secondary-text",
  },
};

export function BillingStatusBadge({ status }: { status: DisplayStatus }) {
  const t = useTranslations();
  const style = styles[status];
  return (
    <span
      className={`${pill} h-auto min-h-5 whitespace-nowrap ${style.className}`}
    >
      {status === "processing" && (
        <span aria-hidden="true" className="loading loading-spinner size-3" />
      )}
      {t(style.key)}
    </span>
  );
}
