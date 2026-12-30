"use client";
import { InvoicePdfActions } from "@/frontend/features/invoices/InvoicePdfActions";
import { useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import type { BillableContract } from "../types/billing.types";
import { formatMinor, formatUsage } from "../utils/billing-format";
import { BillingStatusBadge } from "./BillingStatusBadge";

// Statement lines as the server calculated them; nothing here is saved.
export function BillingPreviewModal({
  contracts,
  period,
  periodLabel,
  onClose,
}: {
  contracts: BillableContract[];
  period: string;
  periodLabel: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  return (
    <Modal
      title={t("billingPreviewTitle")}
      onClose={onClose}
      className="max-w-2xl"
    >
      <p className="text-sm text-secondary-text">{periodLabel}</p>
      <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
        {contracts.map((row) => {
          const lines: [string, string, string?][] = [
            [t("billingLineRent"), formatMinor(row.rentMinor, row.currency)],
            [t("billingLineFees"), formatMinor(row.feesMinor, row.currency)],
          ];
          for (const [key, charge] of [
            ["billingLineElectricity", row.electricity],
            ["billingLineWater", row.water],
          ] as const)
            if (charge)
              lines.push([
                t(key),
                formatMinor(charge.amountMinor, row.currency),
                `${formatUsage(charge.usage, charge.unit, t)} · ${formatMinor(charge.sourceMinor, charge.sourceCurrency)}`,
              ]);
          if (row.chargesMinor !== "0")
            lines.push([
              t("billingLineCharges"),
              formatMinor(row.chargesMinor, row.currency),
            ]);
          if (row.discountsMinor !== "0")
            lines.push([
              t("billingLineDiscounts"),
              "−" + formatMinor(row.discountsMinor, row.currency),
            ]);
          return (
            <article
              key={row.id}
              className="rounded-lg border border-base-300 p-4"
            >
              <header className="mb-2 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold khmer-safe">{row.tenant}</h3>
                  <p className="text-xs text-secondary-text khmer-safe">
                    {row.reference} · {row.property} ·{" "}
                    {t("billingRoomLabel", { room: row.room })}
                  </p>
                </div>
                <BillingStatusBadge status={row.status} />
              </header>
              <dl className="divide-y divide-base-300 text-sm">
                {lines.map(([label, value, detail]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 py-1.5"
                  >
                    <dt className="khmer-safe">
                      {label}
                      {detail && (
                        <span className="block text-xs text-secondary-text">
                          {detail}
                        </span>
                      )}
                    </dt>
                    <dd className="tabular-nums">{value}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 py-1.5 font-semibold">
                  <dt>{t("billingLineTotal")}</dt>
                  <dd className="tabular-nums">
                    {formatMinor(row.totalMinor, row.currency)}
                    {row.otherTotal && (
                      <span className="block text-xs font-normal text-secondary-text">
                        {formatMinor(
                          row.otherTotal.minor,
                          row.otherTotal.currency,
                        )}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
              {row.issues.length > 0 && (
                <p className="mt-2 text-xs text-error-text khmer-safe">
                  {row.issues
                    .map((issue) => t("billingIssue_" + issue))
                    .join(", ")}
                </p>
              )}
              {(row.invoice || row.status === "unbilled") && (
                <div className="mt-3 flex justify-end">
                  <InvoicePdfActions
                    document={row.invoice ?? {
                      id: row.id,
                      reference: row.reference,
                      period,
                      totalMinor: row.totalMinor,
                    }}
                  />
                </div>
              )}
            </article>
          );
        })}
      </div>
      <div className="modal-action">
        <button type="button" className="btn" onClick={onClose}>
          {t("billingClose")}
        </button>
      </div>
    </Modal>
  );
}
