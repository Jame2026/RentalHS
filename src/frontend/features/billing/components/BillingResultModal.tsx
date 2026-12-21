"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import {
  ArrowDownTrayIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from "@/frontend/lib/icons";
import type { BillingResult, GenerationOutcome } from "../types/billing.types";
import { formatMinor } from "../utils/billing-format";

const outcomeKeys: Record<GenerationOutcome, string> = {
  generated: "billingResultGenerated",
  alreadyBilled: "billingResultAlreadyBilled",
  missingReadings: "billingResultMissing",
  incomplete: "billingResultIncomplete",
  changed: "billingResultChanged",
  failed: "billingResultFailedCount",
};

function downloadSummary(
  result: BillingResult,
  label: (o: GenerationOutcome) => string,
) {
  const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const lines = [
    ["Contract", "Tenant", "Room", "Outcome", "Invoice", "Total (minor units)"],
    ...result.results.map((row) => [
      row.contractId,
      row.tenant,
      row.room,
      label(row.outcome),
      row.invoice?.number ?? "",
      row.invoice?.totalMinor ?? "",
    ]),
  ];
  // A byte-order mark lets spreadsheet apps read Khmer names correctly.
  const csv =
    "\uFEFF" + lines.map((line) => line.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `billing-${result.period}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function BillingResultModal({
  result,
  pdf,
  onClose,
}: {
  result: BillingResult;
  pdf: boolean;
  onClose: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [review, setReview] = useState(false);
  const { counts } = result;
  const skipped = result.results.filter((row) => row.outcome !== "generated");
  const generated = result.results.filter((row) => row.invoice);
  const success = counts.generated > 0;
  const title = !success
    ? t("billingResultFailed")
    : skipped.length
      ? t("billingResultPartial")
      : t("billingResultTitle");
  const label = (outcome: GenerationOutcome) => t(outcomeKeys[outcome]);
  return (
    <Modal title={title} onClose={onClose} className="max-w-lg">
      <div className="flex items-center gap-3">
        {success ? (
          <CheckCircleIcon
            aria-hidden="true"
            className="size-8 text-success-text"
          />
        ) : (
          <ExclamationTriangleIcon
            aria-hidden="true"
            className="size-8 text-warning-text"
          />
        )}
        {result.sample && (
          <p className="text-sm text-secondary-text">
            {t("billingResultSample")}
          </p>
        )}
      </div>
      <dl className="divide-y divide-base-300 text-sm" aria-live="polite">
        <div className="flex justify-between py-1.5 font-semibold">
          <dt>{t("billingResultTotal")}</dt>
          <dd className="tabular-nums">{result.total}</dd>
        </div>
        {(Object.keys(outcomeKeys) as GenerationOutcome[])
          .filter(
            (outcome) =>
              outcome === "generated" ||
              outcome === "failed" ||
              counts[outcome] > 0,
          )
          .map((outcome) => (
            <div key={outcome} className="flex justify-between py-1.5">
              <dt className="text-secondary-text khmer-safe">
                {label(outcome)}
              </dt>
              <dd className="tabular-nums">{counts[outcome]}</dd>
            </div>
          ))}
      </dl>
      {review && skipped.length > 0 && (
        <ul className="max-h-48 divide-y divide-base-300 overflow-y-auto rounded-lg border border-base-300 text-sm">
          {skipped.map((row) => (
            <li
              key={row.contractId}
              className="flex justify-between gap-3 px-3 py-2"
            >
              <span className="khmer-safe">
                {row.tenant} · {row.room}
              </span>
              <span className="text-secondary-text khmer-safe">
                {label(row.outcome)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {pdf && generated.length > 0 && (
        <ul className="max-h-48 divide-y divide-base-300 overflow-y-auto rounded-lg border border-base-300 text-sm">
          {generated.map((row) => (
            <li
              key={row.contractId}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <span className="khmer-safe">
                {row.invoice!.number} · {row.tenant}
                <span className="block text-xs text-secondary-text tabular-nums">
                  {formatMinor(row.invoice!.totalMinor, row.invoice!.currency)}
                </span>
              </span>
              {result.sample ? (
                <span className="text-xs text-secondary-text">
                  {t("billingPdfUnavailable")}
                </span>
              ) : (
                <a
                  className="btn btn-ghost btn-xs"
                  href={`/api/v1/invoices/${row.invoice!.id}/pdf`}
                  download
                >
                  <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
                  {t("billingResultPdf")}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="modal-action flex-wrap">
        {skipped.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost"
            aria-expanded={review}
            onClick={() => setReview(!review)}
          >
            {t("billingResultReview")}
          </button>
        )}
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => downloadSummary(result, label)}
        >
          {t("billingResultDownload")}
        </button>
        {success && (
          <Link
            className="btn btn-outline"
            href={`/${locale}/invoices?period=${result.period}`}
          >
            {t("billingResultViewInvoices")}
          </Link>
        )}
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t("billingClose")}
        </button>
      </div>
    </Modal>
  );
}
