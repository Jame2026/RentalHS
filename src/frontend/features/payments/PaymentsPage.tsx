"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import type {
  PaymentDetail,
  PaymentListRow,
  PaymentPageData,
  ReferenceDuplicateWarning,
} from "@/shared/types/payment.types";
import { PaymentForm } from "./PaymentForm";
import { ReceiptPanel } from "./ReceiptPanel";

function methodBadgeTone(
  method: PaymentListRow["displayMethod"],
): "success" | "info" | "error" | "neutral" {
  switch (method) {
    case "cash":
      return "success";
    case "bank":
      return "info";
    case "khqr":
      return "error";
    default:
      return "neutral";
  }
}

export default function PaymentsPage({
  data,
  locale,
}: {
  data: PaymentPageData;
  locale: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [selected, setSelected] = useState<PaymentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [warningNotice, setWarningNotice] = useState<string | null>(null);

  const q = searchParams.get("q") ?? "";
  const method = searchParams.get("method") ?? "";
  const use = searchParams.get("use") ?? "";
  const status = searchParams.get("status") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const hasFilters = Boolean(q || method || use || status || from || to);

  const [searchInput, setSearchInput] = useState(q);

  function updateParams(patch: Record<string, string>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function clearFilters() {
    setSearchInput("");
    router.push(pathname);
  }

  async function openReceipt(row: PaymentListRow) {
    setLoadingDetail(true);
    setNotice(null);
    setSheetOpen(true);
    try {
      const res = await fetch(`/api/v1/payments/${encodeURIComponent(row.id)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed");
      const detail = (await res.json()) as PaymentDetail;
      setSelected(detail);
    } catch {
      setSelected(null);
    } finally {
      setLoadingDetail(false);
    }
  }

  function handleRecordSuccess(
    payment: PaymentDetail,
    warnings: ReferenceDuplicateWarning[],
  ) {
    setSelected(payment);
    setNotice(t("paymentsSavedSuccess", { receipt: payment.receiptNo }));
    setWarningNotice(
      warnings.length
        ? t("paymentsReferenceDuplicate", {
            ref: warnings[0].referenceNo,
            receipt: warnings[0].receiptNo,
            date: warnings[0].paidDate,
          })
        : null,
    );
    router.refresh();
  }

  function handleVoided(updated: PaymentDetail) {
    setSelected(updated);
    setNotice(t("paymentsVoidSuccess", { receipt: updated.receiptNo }));
    router.refresh();
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const fromRow = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const toRow = Math.min(data.total, data.page * data.pageSize);

  const methodText = (row: PaymentListRow) => {
    if (row.displayMethod === "cash") return t("paymentsMethodCash");
    if (row.displayMethod === "bank") return t("paymentsMethodBank");
    if (row.displayMethod === "khqr") return t("paymentsMethodKhqr");
    return t("paymentsMethodMixed");
  };

  const useText = (row: PaymentListRow) => {
    const labels = row.uses.map((u) =>
      u === "invoice"
        ? t("paymentsUseInvoice")
        : u === "security_deposit"
          ? t("paymentsUseDeposit")
          : t("paymentsUseAdvance"),
    );
    return labels.join(", ");
  };

  const tenantDisplay = (row: PaymentListRow) =>
    locale === "km" && row.tenantNameKm ? row.tenantNameKm : row.tenantName;

  const sideContent = loadingDetail ? (
    <p role="status" className="khmer-safe py-8 text-center text-sm text-base-content/60">
      {t("paymentsLoading")}
    </p>
  ) : selected ? (
    <ReceiptPanel
      payment={selected}
      onClose={() => {
        setSelected(null);
        setSheetOpen(false);
      }}
      onVoided={handleVoided}
    />
  ) : (
    <PaymentForm
      exchangeRate={data.exchangeRate}
      today={data.today}
      locale={locale}
      onSuccess={handleRecordSuccess}
      onClose={sheetOpen ? () => setSheetOpen(false) : undefined}
    />
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="khmer-safe text-2xl font-bold tracking-tight">
            {t("payments")}
          </h1>
          <p className="khmer-safe mt-0.5 text-sm text-base-content/65">
            {t("paymentsToday")}: {data.today} ·{" "}
            {data.exchangeRate
              ? t("paymentsExchangeRateLabel", { rate: data.exchangeRate })
              : t("paymentsNoRate")}
          </p>
        </div>
        {data.canRecord ? (
          <Link
            href={`/${locale}/payments/new`}
            className="btn btn-payment btn-sm h-10 px-3 khmer-safe"
          >
            {t("paymentsNewButton")}
          </Link>
        ) : null}
      </div>

      {/* Notices */}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {warningNotice ? <Alert tone="warning">{warningNotice}</Alert> : null}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
          <p className="khmer-safe text-xs font-medium text-base-content/65">
            {t("paymentsReceivedThisMonth")}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--color-payment)]">
            ${data.stats.receivedThisMonthUsd}
          </p>
        </div>
        <div className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
          <p className="khmer-safe text-xs font-medium text-base-content/65">
            {t("paymentsReceivedToday")}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">
            ${data.stats.receivedTodayUsd}
          </p>
        </div>
        <div className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
          <p className="khmer-safe text-xs font-medium text-base-content/65">
            {t("paymentsStillToCollect")}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-error">
            ${data.stats.stillToCollectUsd}
          </p>
        </div>
        <div className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
          <p className="khmer-safe text-xs font-medium text-base-content/65">
            {t("paymentsAdvanceHeld")}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">
            ${data.stats.advancePaymentsHeldUsd}
          </p>
        </div>
      </div>

      {/* Main 70 / 30 layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(320px,3fr)] lg:items-start">
        {/* Left: Filters + Table / Cards */}
        <div className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
          {/* Filters */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateParams({ q: searchInput.trim() });
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="min-w-[200px] flex-1">
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t("paymentsSearchPlaceholder")}
                aria-label={t("paymentsSearchPlaceholder")}
              />
            </div>
            <select
              className="select select-bordered select-sm khmer-safe"
              value={method}
              onChange={(e) => updateParams({ method: e.target.value })}
              aria-label={t("paymentsAllMethods")}
            >
              <option value="">{t("paymentsAllMethods")}</option>
              <option value="cash">{t("paymentsMethodCash")}</option>
              <option value="bank">{t("paymentsMethodBank")}</option>
              <option value="khqr">{t("paymentsMethodKhqr")}</option>
              <option value="mixed">{t("paymentsMethodMixed")}</option>
            </select>
            <select
              className="select select-bordered select-sm khmer-safe"
              value={use}
              onChange={(e) => updateParams({ use: e.target.value })}
              aria-label={t("paymentsAllUses")}
            >
              <option value="">{t("paymentsAllUses")}</option>
              <option value="invoice">{t("paymentsUseInvoice")}</option>
              <option value="security_deposit">{t("paymentsUseDeposit")}</option>
              <option value="advance_payment">{t("paymentsUseAdvance")}</option>
            </select>
            <select
              className="select select-bordered select-sm khmer-safe"
              value={status}
              onChange={(e) => updateParams({ status: e.target.value })}
              aria-label={t("paymentsAllStatuses")}
            >
              <option value="">{t("paymentsAllStatuses")}</option>
              <option value="paid">{t("paymentsStatusPaid")}</option>
              <option value="voided">{t("paymentsStatusVoided")}</option>
            </select>
            <input
              type="date"
              className="input input-bordered input-sm"
              value={from}
              onChange={(e) => updateParams({ from: e.target.value })}
              aria-label={t("paymentsFromDate")}
            />
            <input
              type="date"
              className="input input-bordered input-sm"
              value={to}
              onChange={(e) => updateParams({ to: e.target.value })}
              aria-label={t("paymentsToDate")}
            />
            {hasFilters ? (
              <Button
                type="button"
                className="btn-ghost btn-sm"
                onClick={clearFilters}
              >
                {t("paymentsClearFilters")}
              </Button>
            ) : null}
          </form>

          {/* Table / Empty / No results */}
          {data.rows.length === 0 ? (
            hasFilters ? (
              <EmptyState>
                <span className="khmer-safe block font-semibold">
                  {t("paymentsNoResultsTitle")}
                </span>
                <span className="khmer-safe mt-1 block text-sm">
                  {t("paymentsNoResultsBody")}
                </span>
                <Button
                  type="button"
                  className="btn-ghost btn-sm mt-3"
                  onClick={clearFilters}
                >
                  {t("paymentsClearFilters")}
                </Button>
              </EmptyState>
            ) : (
              <EmptyState>
                <span className="khmer-safe block font-semibold">
                  {t("paymentsEmptyTitle")}
                </span>
                <span className="khmer-safe mt-1 block text-sm">
                  {t("paymentsEmptyBody")}
                </span>
              </EmptyState>
            )
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="table w-full">
                  <thead>
                    <tr className="text-xs text-base-content/65">
                      <th className="khmer-safe">{t("paymentsColReceipt")}</th>
                      <th className="khmer-safe">{t("paymentsColTenant")}</th>
                      <th className="khmer-safe">{t("paymentsColUsedFor")}</th>
                      <th className="khmer-safe">{t("paymentsColMethod")}</th>
                      <th className="khmer-safe text-right">{t("paymentsColAmount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => {
                      const voided = row.status === "voided";
                      const isSelected = selected?.id === row.id;
                      return (
                        <tr
                          key={row.id}
                          className={`cursor-pointer hover:bg-base-200/50 ${
                            isSelected ? "bg-primary/5" : ""
                          }`}
                          onClick={() => openReceipt(row)}
                        >
                          <td>
                            <button
                              type="button"
                              className="text-left font-medium text-primary hover:underline tabular-nums"
                              onClick={(e) => {
                                e.stopPropagation();
                                void openReceipt(row);
                              }}
                            >
                              {row.receiptNo}
                            </button>
                            <p className="text-xs text-base-content/60 tabular-nums">
                              {row.paidDate}
                            </p>
                          </td>
                          <td>
                            <p className="khmer-safe font-medium">
                              {tenantDisplay(row)}
                            </p>
                            {row.roomUnit ? (
                              <p className="khmer-safe text-xs text-base-content/60">
                                {t("paymentsRoom")} {row.roomUnit}
                              </p>
                            ) : null}
                          </td>
                          <td className="khmer-safe text-sm">{useText(row)}</td>
                          <td>
                            <Badge tone={methodBadgeTone(row.displayMethod)}>
                              {methodText(row)}
                            </Badge>
                            {row.referenceSummary ? (
                              <p className="mt-0.5 text-xs text-base-content/60">
                                {row.referenceSummary}
                              </p>
                            ) : null}
                          </td>
                          <td className="text-right">
                            <p
                              className={`font-semibold tabular-nums ${
                                voided ? "line-through text-base-content/50" : ""
                              }`}
                            >
                              ${row.totalUsd}
                            </p>
                            {voided ? (
                              <Badge tone="error">{t("paymentsStatusVoided")}</Badge>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-2 md:hidden">
                {data.rows.map((row) => {
                  const voided = row.status === "voided";
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className="w-full rounded-lg border border-base-300 bg-base-100 p-3 text-left transition hover:bg-base-200/40"
                      onClick={() => openReceipt(row)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-primary tabular-nums">
                            {row.receiptNo}
                          </p>
                          <p className="text-xs text-base-content/60 tabular-nums">
                            {row.paidDate}
                          </p>
                        </div>
                        <div className="text-right">
                          <p
                            className={`text-sm font-bold tabular-nums ${
                              voided ? "line-through text-base-content/50" : ""
                            }`}
                          >
                            ${row.totalUsd}
                          </p>
                          {voided ? (
                            <Badge tone="error">{t("paymentsStatusVoided")}</Badge>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="khmer-safe font-medium">{tenantDisplay(row)}</p>
                          <p className="khmer-safe text-base-content/60">
                            {row.roomUnit ? `${t("paymentsRoom")} ${row.roomUnit} · ` : ""}
                            {useText(row)}
                          </p>
                        </div>
                        <div className="text-right">
                          <Badge tone={methodBadgeTone(row.displayMethod)}>
                            {methodText(row)}
                          </Badge>
                          {row.referenceSummary ? (
                            <p className="mt-0.5 text-[11px] text-base-content/60">
                              {row.referenceSummary}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-300 pt-3 text-xs text-base-content/70">
                <span className="khmer-safe">
                  {t("paymentsShowing", {
                    from: fromRow,
                    to: toRow,
                    total: data.total,
                  })}
                </span>
                {totalPages > 1 ? (
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={data.page <= 1}
                      onClick={() => updateParams({ page: String(data.page - 1) })}
                    >
                      {t("paymentsPrev")}
                    </Button>
                    <Button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={data.page >= totalPages}
                      onClick={() => updateParams({ page: String(data.page + 1) })}
                    >
                      {t("paymentsNext")}
                    </Button>
                  </div>
                ) : null}
              </div>
            </>
          )}
        </div>

        {/* Right (~30%): Desktop sticky panel */}
        <aside className="hidden rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm lg:sticky lg:top-4 lg:block">
          {sideContent}
        </aside>
      </div>

      {/* Mobile full-screen sheet */}
      {sheetOpen ? (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-base-100 p-4 lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          {sideContent}
        </div>
      ) : null}
    </div>
  );
}
