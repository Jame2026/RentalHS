"use client";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import { Alert } from "@/frontend/components/ui/Alert";
import { ArrowDownTrayIcon, LockClosedIcon } from "@/frontend/lib/icons";
import { ledgerApi } from "../api/tenant-ledger.api";
import { ledgerKeys } from "../hooks/useLedgerSummary";
import type { LedgerRow } from "../types/tenant-ledger.types";
import {
  describeEntry,
  formatLedgerDate,
  formatLedgerMoney,
} from "../utils/ledger-format";
import { useLedgerText } from "./LedgerTableRow";

// Read-only: posted entries are never edited here. Actions appear only when
// the entry has the record behind them.
export function LedgerTransactionModal({
  tenantId,
  row,
  sample,
  onClose,
}: {
  tenantId: string;
  row: LedgerRow;
  sample: boolean;
  onClose: () => void;
}) {
  const t = useTranslations();
  const text = useLedgerText();
  const query = useQuery({
    queryKey: ledgerKeys.entry(tenantId, row.id),
    queryFn: () => ledgerApi.entry(tenantId, row.id),
  });
  const detail = query.data;
  const money = (minor: string) => formatLedgerMoney(minor, row.currency);
  const items: [string, React.ReactNode][] = detail
    ? [
        [
          t("ledgerDetailId"),
          <code key="id" className="text-xs">
            {detail.id}
          </code>,
        ],
        [t("ledgerColType"), t("ledgerType_" + detail.type)],
        [t("ledgerTenant"), `${detail.tenant.name} · ${detail.tenant.code}`],
        [t("ledgerProperty"), detail.tenant.property ?? "—"],
        [t("ledgerRoom"), detail.tenant.room ?? "—"],
        [t("ledgerContract"), detail.tenant.contract ?? "—"],
        [t("ledgerDetailInvoice"), detail.invoice?.number ?? "—"],
        [t("ledgerDetailPayment"), detail.payment?.number ?? "—"],
        [
          t("ledgerColDate"),
          `${formatLedgerDate(detail.date)} · ${t("ledgerDetailDateTime")} ${new Date(detail.postedAt).toLocaleString("en-GB", { timeZone: "Asia/Phnom_Penh" })}`,
        ],
        [t("ledgerColDescription"), describeEntry(detail, text)],
        [
          t("ledgerColDebit"),
          detail.debitMinor === "0" ? "—" : money(detail.debitMinor),
        ],
        [
          t("ledgerColCredit"),
          detail.creditMinor === "0" ? "—" : money(detail.creditMinor),
        ],
        [t("ledgerDetailPrevious"), money(detail.previousBalanceMinor)],
        [t("ledgerDetailRunning"), money(detail.balanceMinor)],
        [t("ledgerCsvCurrency"), detail.currency],
        ...(detail.payment
          ? ([
              [
                t("ledgerDetailMethod"),
                t("ledgerMethod_" + detail.payment.method),
              ],
              [t("ledgerDetailProviderRef"), detail.payment.reference ?? "—"],
              [t("ledgerDetailReceipt"), detail.payment.receipt ?? "—"],
            ] as [string, React.ReactNode][])
          : []),
        [t("ledgerDetailRecordedBy"), detail.recordedBy ?? "—"],
        [
          t("ledgerDetailStatus"),
          detail.reversedBy
            ? t("ledgerDetailReversedBy", { reference: detail.reversedBy })
            : detail.reversalOf
              ? t("ledgerDetailReversalOf", { reference: detail.reversalOf })
              : t("ledgerDetailPosted"),
        ],
        [t("ledgerDetailAttachments"), t("ledgerDetailNoAttachments")],
        ...(detail.notes
          ? ([[t("ledgerDetailNotes"), detail.notes]] as [
              string,
              React.ReactNode,
            ][])
          : []),
      ]
    : [];
  return (
    <Modal
      title={`${t("ledgerDetailTitle")} · ${row.reference ?? ""}`}
      onClose={onClose}
      className="max-w-2xl"
    >
      {query.isPending && (
        <div className="grid gap-2" aria-busy="true">
          {Array.from({ length: 8 }, (_, index) => (
            <span key={index} className="skeleton h-5 w-full" />
          ))}
        </div>
      )}
      {query.isError && (
        <Alert>
          {t("ledgerLoadError")}{" "}
          <button
            type="button"
            className="link"
            onClick={() => query.refetch()}
          >
            {t("ledgerRetry")}
          </button>
        </Alert>
      )}
      {detail && (
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          {items.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-secondary-text khmer-safe">{label}</dt>
              <dd className="break-words font-medium khmer-safe tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="flex items-start gap-2 text-xs text-secondary-text khmer-safe">
        <LockClosedIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t("ledgerDetailImmutable")}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {detail?.invoice && !sample && (
          <a
            className="btn btn-sm h-10 rounded-lg border-base-300 bg-base-100"
            href={`/api/v1/invoices/${encodeURIComponent(detail.invoice.id)}/pdf`}
          >
            <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
            {t("ledgerDownloadInvoice")}
          </a>
        )}
        <button
          type="button"
          className="btn btn-primary btn-sm h-10 rounded-lg"
          onClick={onClose}
        >
          {t("ledgerClose")}
        </button>
      </div>
    </Modal>
  );
}
