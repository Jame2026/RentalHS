"use client";
import { useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import { ExclamationTriangleIcon } from "@/frontend/lib/icons";
import type { BillingPreview } from "../types/billing.types";
import { formatByCurrency } from "../utils/billing-format";

export function BillingConfirmModal({
  preview,
  property,
  periodLabel,
  busy,
  onCancel,
  onPreview,
  onConfirm,
}: {
  preview: BillingPreview;
  property: string;
  periodLabel: string;
  busy: boolean;
  onCancel: () => void;
  onPreview: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations();
  const missing = preview.skipped.filter(
    (row) => row.reason === "missingReadings",
  ).length;
  const { totals } = preview;
  const rows: [string, string | string[]][] = [
    [t("billingConfirmProperty"), property],
    [t("billingConfirmPeriod"), periodLabel],
    [t("billingSummarySelected"), String(preview.selected)],
    [t("billingSummaryEligible"), String(preview.eligible.length)],
    [t("billingConfirmSkipped"), String(preview.skipped.length)],
    [t("billingSummaryMissing"), String(missing)],
    [t("billingTotalRent"), formatByCurrency(totals.rent)],
    [t("billingTotalFees"), formatByCurrency(totals.fees)],
    [t("billingTotalElectricity"), formatByCurrency(totals.electricity)],
    [t("billingTotalWater"), formatByCurrency(totals.water)],
    [t("billingTotalCharges"), formatByCurrency(totals.charges)],
    [t("billingTotalDiscounts"), formatByCurrency(totals.discounts)],
    [t("billingTotalInvoice"), formatByCurrency(totals.total)],
    [t("billingTotalAdvance"), formatByCurrency(totals.advance)],
    [t("billingTotalDue"), formatByCurrency(totals.due)],
  ];
  return (
    <Modal
      title={t("billingConfirmTitle")}
      onClose={onCancel}
      className="max-w-lg"
    >
      <dl className="divide-y divide-base-300 text-sm">
        {rows.map(([label, value], index) => (
          <div
            key={label}
            className={`flex justify-between gap-4 py-1.5 ${index === 12 || index === 14 ? "font-semibold" : ""}`}
          >
            <dt className="text-secondary-text khmer-safe">{label}</dt>
            <dd className="text-right tabular-nums">
              {(Array.isArray(value) ? value : [value]).map((item) => (
                <span key={item} className="block">
                  {item}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <div
        role="note"
        className="alert alert-soft alert-warning items-start text-sm"
      >
        <ExclamationTriangleIcon
          aria-hidden="true"
          className="size-5 shrink-0"
        />
        <span className="khmer-safe">{t("billingConfirmWarning")}</span>
      </div>
      <div className="modal-action flex-wrap">
        <button
          type="button"
          className="btn"
          onClick={onCancel}
          disabled={busy}
        >
          {t("billingCancel")}
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={onPreview}
          disabled={busy}
        >
          {t("billingPreviewStatements")}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onConfirm}
          disabled={busy || !preview.eligible.length}
        >
          {busy && <span className="loading loading-spinner loading-xs" />}
          {t("billingConfirmGenerate")}
        </button>
      </div>
    </Modal>
  );
}
