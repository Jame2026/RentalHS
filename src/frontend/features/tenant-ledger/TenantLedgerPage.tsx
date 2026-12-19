"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { LedgerApiError } from "./api/tenant-ledger.api";
import { useLedgerExport } from "./hooks/useLedgerExport";
import { useLedgerFilters } from "./hooks/useLedgerFilters";
import { useLedgerSummary } from "./hooks/useLedgerSummary";
import { useTenantLedger } from "./hooks/useTenantLedger";
import type {
  LedgerFilters,
  LedgerPage,
  LedgerRow,
  LedgerSummary,
} from "./types/tenant-ledger.types";
import { LedgerCurrencyFilter } from "./components/LedgerCurrencyFilter";
import { LedgerDateFilter } from "./components/LedgerDateFilter";
import { LedgerExplanation } from "./components/LedgerExplanation";
import { LedgerExportButtons } from "./components/LedgerExportButtons";
import { LedgerPagination } from "./components/LedgerPagination";
import { LedgerSummaryCards } from "./components/LedgerSummaryCards";
import { LedgerTable } from "./components/LedgerTable";
import { LedgerTableFooter } from "./components/LedgerTableFooter";
import { LedgerTransactionModal } from "./components/LedgerTransactionModal";
import { TenantLedgerHeader } from "./components/TenantLedgerHeader";

const sameFilters = (a: LedgerFilters, b: LedgerFilters) =>
  a.from === b.from &&
  a.to === b.to &&
  a.currency === b.currency &&
  a.page === b.page &&
  a.limit === b.limit;

function ErrorAlert({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const t = useTranslations();
  const status = error instanceof LedgerApiError ? error.status : 500;
  return (
    <Alert>
      <span className="khmer-safe">
        {status === 0
          ? t("ledgerNetworkError")
          : status === 404
            ? t("ledgerNotFoundBody")
            : status === 403
              ? t("ledgerDenied")
              : status === 400
                ? t("ledgerInvalidRange")
                : t("ledgerLoadError")}
      </span>
      <button type="button" className="btn btn-sm" onClick={onRetry}>
        {t("ledgerRetry")}
      </button>
    </Alert>
  );
}

export function TenantLedgerPage({
  tenantId,
  initialFilters,
  summary: initialSummary,
  page: initialPage,
}: {
  tenantId: string;
  initialFilters: LedgerFilters;
  summary: LedgerSummary;
  page: LedgerPage;
}) {
  const t = useTranslations();
  const { filters, update } = useLedgerFilters(initialFilters);
  const initial = sameFilters(filters, initialFilters);
  const sameRange =
    filters.from === initialFilters.from &&
    filters.to === initialFilters.to &&
    filters.currency === initialFilters.currency;
  const summary = useLedgerSummary(
    tenantId,
    filters,
    sameRange ? initialSummary : undefined,
  );
  const ledger = useTenantLedger(
    tenantId,
    filters,
    initial ? initialPage : undefined,
  );
  const exporter = useLedgerExport(tenantId, filters);
  const [open, setOpen] = useState<LedgerRow | null>(null);
  const data = summary.data;
  const currency = data?.totals.currency ?? "USD";
  const filtered = !!(filters.from || filters.to);
  const failure = summary.error ?? ledger.error;
  return (
    <div className="grid gap-5">
      <TenantLedgerHeader
        tenant={data?.tenant}
        actions={
          <LedgerExportButtons
            busy={exporter.busy}
            onPrint={exporter.print}
            onCsv={exporter.downloadCsv}
          />
        }
      />
      {data?.sample && (
        <Alert tone="info" className="khmer-safe">
          {t("ledgerSampleNotice")}
        </Alert>
      )}
      {exporter.failed && <Alert>{t("ledgerExportError")}</Alert>}
      {failure && (
        <ErrorAlert
          error={failure}
          onRetry={() => {
            void summary.refetch();
            void ledger.refetch();
          }}
        />
      )}
      <LedgerSummaryCards
        totals={data?.totals}
        loading={summary.isFetching && !data}
      />
      <section className="panel overflow-hidden" aria-label={t("ledgerTitle")}>
        <div className="grid gap-3 p-5 pb-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <LedgerDateFilter
              from={filters.from}
              to={filters.to}
              onApply={(range) => update({ ...range, page: 1 })}
            />
            <LedgerCurrencyFilter
              currencies={data?.currencies ?? []}
              value={currency}
              onChange={(next) => update({ currency: next, page: 1 })}
            />
          </div>
          <LedgerExplanation />
        </div>
        <div className="border-t border-base-300">
          <LedgerTable
            rows={ledger.data?.rows ?? []}
            loading={ledger.isFetching}
            emptyText={filtered ? t("ledgerEmptyRange") : t("ledgerEmptyBody")}
            onOpen={setOpen}
          />
        </div>
        {data && (data.totals.count > 0 || filtered) && (
          <LedgerTableFooter totals={data.totals} />
        )}
        {ledger.data && ledger.data.total > 0 && (
          <LedgerPagination
            page={filters.page}
            limit={filters.limit}
            total={ledger.data.total}
            onChange={(change) => update(change)}
          />
        )}
      </section>
      {open && (
        <LedgerTransactionModal
          tenantId={tenantId}
          row={open}
          sample={!!data?.sample}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
