"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import type {
  PaymentDetail,
  PaymentListRow,
  PaymentTenantOption,
  ReferenceDuplicateWarning,
} from "@/shared/types/payment.types";
import {
  computeDefaultSplit,
  formatKhrDisplay,
  formatUsd,
  khrToUsdCents,
  tryParseKhrRiel,
  tryParseUsdCents,
  usdCentsToKhr,
} from "./payment-math";
import { ReceiptPanel } from "./ReceiptPanel";

function newRequestKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `pay-${crypto.randomUUID()}`;
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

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

function formatDmy(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

export type PaymentDeskProps = {
  locale: string;
  today: string;
  exchangeRate: string | null;
  initialTenants: PaymentTenantOption[];
  initialTenantId: string | null;
  initialLatestPayments: PaymentListRow[];
};

export function PaymentDesk({
  locale,
  today,
  exchangeRate,
  initialTenants,
  initialTenantId,
  initialLatestPayments,
}: PaymentDeskProps) {
  const t = useTranslations();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const requestKeyRef = useRef<string>(newRequestKey());
  const submittingRef = useRef(false);

  const [tenants, setTenants] = useState<PaymentTenantOption[]>(initialTenants);
  const [hasMore, setHasMore] = useState(initialTenants.length >= 30);
  const [loadingMore, setLoadingMore] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(
    initialTenantId ?? initialTenants[0]?.tenantId ?? "",
  );
  const [latestPayments, setLatestPayments] = useState<PaymentListRow[]>(
    initialLatestPayments,
  );

  // Money received
  const [cashUsd, setCashUsd] = useState("");
  const [cashKhr, setCashKhr] = useState("");
  const [bankUsd, setBankUsd] = useState("");
  const [bankRef, setBankRef] = useState("");
  const [khqrUsd, setKhqrUsd] = useState("");
  const [khqrRef, setKhqrRef] = useState("");
  const [note, setNote] = useState("");

  // Split
  const [splits, setSplits] = useState<Record<string, string>>({});
  const [customSplit, setCustomSplit] = useState(false);
  const [splitUpdatedNotice, setSplitUpdatedNotice] = useState(false);

  // Feedback & state
  const [warnings, setWarnings] = useState<ReferenceDuplicateWarning[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<PaymentDetail | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<PaymentDetail | null>(null);
  const [mobileStep, setMobileStep] = useState<1 | 2 | 3>(
    initialTenantId ? 2 : 1,
  );

  const tenant = useMemo(
    () => tenants.find((item) => item.tenantId === selectedId) ?? null,
    [tenants, selectedId],
  );

  // Exact BigInt preview math (shared with PaymentsPage)
  const cashUsdCents = tryParseUsdCents(cashUsd) ?? 0n;
  const cashKhrRiels = tryParseKhrRiel(cashKhr) ?? 0n;
  const cashKhrUsdCents = khrToUsdCents(cashKhrRiels, exchangeRate);
  const bankUsdCents = tryParseUsdCents(bankUsd) ?? 0n;
  const khqrUsdCents = tryParseUsdCents(khqrUsd) ?? 0n;
  const totalUsdCents =
    cashUsdCents + cashKhrUsdCents + bankUsdCents + khqrUsdCents;
  const totalKhrRiels = usdCentsToKhr(totalUsdCents, exchangeRate);

  const hasTypedMoney = Boolean(
    cashUsd.trim() ||
      cashKhr.trim() ||
      bankUsd.trim() ||
      khqrUsd.trim() ||
      bankRef.trim() ||
      khqrRef.trim(),
  );

  // Recalculate split whenever tenant or total changes
  useEffect(() => {
    if (!tenant || savedReceipt) return;
    if (customSplit) {
      setSplits(computeDefaultSplit(totalUsdCents, tenant.openItems));
      setCustomSplit(false);
      setSplitUpdatedNotice(true);
    } else {
      setSplits(computeDefaultSplit(totalUsdCents, tenant.openItems));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.tenantId, totalUsdCents]);

  // Duplicate reference warning check
  useEffect(() => {
    const checks: { method: string; referenceNo: string }[] = [];
    if (bankUsdCents > 0n && bankRef.trim()) {
      checks.push({ method: "bank", referenceNo: bankRef.trim() });
    }
    if (khqrUsdCents > 0n && khqrRef.trim()) {
      checks.push({ method: "khqr", referenceNo: khqrRef.trim() });
    }
    if (!checks.length) {
      setWarnings([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const found: ReferenceDuplicateWarning[] = [];
      for (const c of checks) {
        try {
          const res = await fetch(
            `/api/v1/payments/check-reference?method=${encodeURIComponent(c.method)}&referenceNo=${encodeURIComponent(c.referenceNo)}`,
            { cache: "no-store" },
          );
          if (res.ok) {
            const json = (await res.json()) as {
              warnings: ReferenceDuplicateWarning[];
            };
            found.push(...json.warnings);
          }
        } catch {
          // warning check never blocks recording
        }
      }
      if (active) setWarnings(found);
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [bankUsdCents, bankRef, khqrUsdCents, khqrRef]);

  async function refreshTenants(searchText: string, offset = 0, append = false) {
    if (append) setLoadingMore(true);
    try {
      const params = new URLSearchParams();
      if (searchText.trim()) params.set("q", searchText.trim());
      params.set("offset", String(offset));
      params.set("limit", "30");
      const res = await fetch(`/api/v1/payments/tenants?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        tenants: PaymentTenantOption[];
        hasMore: boolean;
      };
      setHasMore(Boolean(json.hasMore));
      if (append) {
        setTenants((prev) => {
          const existing = new Set(prev.map((p) => p.tenantId));
          return [...prev, ...json.tenants.filter((x) => !existing.has(x.tenantId))];
        });
      } else {
        setTenants(json.tenants);
      }
    } finally {
      if (append) setLoadingMore(false);
    }
  }

  // Debounced server search
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshTenants(query, 0, false);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  async function refreshLatestPayments() {
    try {
      const res = await fetch("/api/v1/payments?page=1", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { rows: PaymentListRow[] };
      setLatestPayments(json.rows.slice(0, 3));
    } catch {
      // ignore refresh failure
    }
  }

  function clearInputs() {
    setCashUsd("");
    setCashKhr("");
    setBankUsd("");
    setBankRef("");
    setKhqrUsd("");
    setKhqrRef("");
    setNote("");
    setSplits({});
    setCustomSplit(false);
    setSplitUpdatedNotice(false);
    setWarnings([]);
    setError(null);
    setSavedReceipt(null);
    requestKeyRef.current = newRequestKey();
  }

  function chooseTenant(nextId: string) {
    if (nextId === selectedId && !savedReceipt) return;
    if (hasTypedMoney && !savedReceipt) {
      const ok = window.confirm(t("paymentsSwitchTenantConfirm"));
      if (!ok) return;
    }
    clearInputs();
    setSelectedId(nextId);
    setMobileStep(2);
  }

  function handleNextTenant() {
    clearInputs();
    setMobileStep(1);
    searchInputRef.current?.focus();
  }

  function handlePaysAllInCash() {
    if (!tenant) return;
    setCashUsd(tenant.totalOwedUsd);
    setCashKhr("");
    setBankUsd("");
    setBankRef("");
    setKhqrUsd("");
    setKhqrRef("");
    setCustomSplit(false);
    setSplitUpdatedNotice(false);
    setError(null);
  }

  // Prevent Enter in amount fields from confirming the payment
  function preventEnterSubmit(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
    }
  }

  const allocatedCents = useMemo(() => {
    if (!tenant) return 0n;
    return tenant.openItems.reduce((sum, item) => {
      const raw = splits[`${item.useType}:${item.targetId}`] ?? "0";
      return sum + (tryParseUsdCents(raw) ?? 0n);
    }, 0n);
  }, [tenant, splits]);

  const advanceCents =
    totalUsdCents > allocatedCents ? totalUsdCents - allocatedCents : 0n;

  async function handleConfirmPayment() {
    if (submittingRef.current) return;
    setError(null);
    if (!tenant) {
      setError(t("paymentsSelectTenant"));
      return;
    }
    if (totalUsdCents <= 0n) {
      setError(t("paymentsAmountRequired"));
      return;
    }
    if (bankUsdCents > 0n && !bankRef.trim()) {
      setError(t("paymentsReferenceRequired"));
      return;
    }
    if (khqrUsdCents > 0n && !khqrRef.trim()) {
      setError(t("paymentsReferenceRequired"));
      return;
    }
    if (allocatedCents > totalUsdCents) {
      setError(t("paymentsSplitExceedsReceived"));
      return;
    }

    const methods: Record<string, unknown>[] = [];
    if (cashUsdCents > 0n) {
      methods.push({
        method: "cash",
        currency: "USD",
        amount: formatUsd(cashUsdCents),
      });
    }
    if (cashKhrRiels > 0n) {
      methods.push({
        method: "cash",
        currency: "KHR",
        amount: cashKhrRiels.toString(),
      });
    }
    if (bankUsdCents > 0n) {
      methods.push({
        method: "bank",
        currency: "USD",
        amount: formatUsd(bankUsdCents),
        referenceNo: bankRef.trim(),
      });
    }
    if (khqrUsdCents > 0n) {
      methods.push({
        method: "khqr",
        currency: "USD",
        amount: formatUsd(khqrUsdCents),
        referenceNo: khqrRef.trim(),
      });
    }

    const allocations = [];
    for (const item of tenant.openItems) {
      const key = `${item.useType}:${item.targetId}`;
      const cents = tryParseUsdCents(splits[key] ?? "0");
      if (cents === null) {
        setError(t("paymentsAmountRequired"));
        return;
      }
      const owed = tryParseUsdCents(item.amountOwedUsd) ?? 0n;
      if (cents > owed) {
        setError(t("paymentsSplitExceedsOwed"));
        return;
      }
      if (cents > 0n) {
        allocations.push({
          useType: item.useType,
          targetId: item.targetId,
          amountUsd: formatUsd(cents),
          expectedBalanceUsd: item.amountOwedUsd,
        });
      }
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/payments/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestKey: requestKeyRef.current,
          tenantId: tenant.tenantId,
          contractId: tenant.contractId,
          paidDate: today,
          note: note.trim() || undefined,
          methods,
          allocations,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        staleItems?: { targetId: string; newBalanceUsd: string }[];
        payment?: PaymentDetail;
      };
      if (!res.ok) {
        if (json.error === "CONFLICT" && json.staleItems?.length) {
          setError(t("paymentsBalanceChanged"));
          await refreshTenants(query, 0, false);
        } else {
          setError(json.message ?? t("paymentsLoadError"));
        }
        return;
      }
      if (json.payment) {
        setSavedReceipt(json.payment);
        await Promise.all([
          refreshTenants(query, 0, false),
          refreshLatestPayments(),
        ]);
      }
    } catch {
      setError(t("paymentsLoadError"));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function openLatestReceipt(row: PaymentListRow) {
    try {
      const res = await fetch(`/api/v1/payments/${encodeURIComponent(row.id)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const detail = (await res.json()) as PaymentDetail;
      setViewingReceipt(detail);
    } catch {
      // ignore
    }
  }

  function renderStatusLabel(item: PaymentTenantOption) {
    switch (item.statusLabel) {
      case "overdue":
        return (
          <span className="khmer-safe text-xs font-medium text-error">
            {t("paymentsOverdue")}
          </span>
        );
      case "moving_in":
        return (
          <span className="khmer-safe text-xs font-medium text-warning">
            {t("paymentsMovingIn")}
          </span>
        );
      case "to_pay":
        return (
          <span className="khmer-safe text-xs font-medium text-warning">
            {t("paymentsToPay")}
          </span>
        );
      case "advance":
        return (
          <span className="khmer-safe text-xs font-medium text-success">
            {t("paymentsAdvanceBadge", { amount: item.advanceHeldUsd })}
          </span>
        );
      default:
        return (
          <span className="khmer-safe text-xs font-medium text-success">
            {t("paymentsPaid")}
          </span>
        );
    }
  }

  const tenantDisplayName = (item: PaymentTenantOption) =>
    locale === "km" && item.tenantNameKm ? item.tenantNameKm : item.tenantName;

  function onTenantListScroll(event: React.UIEvent<HTMLDivElement>) {
    if (!hasMore || loadingMore) return;
    const el = event.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
      void refreshTenants(query, tenants.length, true);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="khmer-safe text-2xl font-bold tracking-tight">
            {t("paymentsRecordPayment")}
          </h1>
          <p className="khmer-safe mt-0.5 text-sm text-base-content/65">
            {t("paymentsToday")}: {formatDmy(today)} ·{" "}
            {exchangeRate
              ? t("paymentsExchangeRateLabel", { rate: exchangeRate })
              : t("paymentsNoRate")}
          </p>
        </div>
        <Link
          href={`/${locale}/payments`}
          className="btn btn-outline btn-sm khmer-safe"
        >
          {t("paymentsAllPayments")}
        </Link>
      </div>

      {/* 3-step layout: desktop 3-col, tablet step 1 above 2+3, phone 1 step at a time */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Step 1: Choose tenant */}
        <section
          className={`rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm md:col-span-2 xl:col-span-1 ${
            mobileStep !== 1 ? "hidden md:block" : "block"
          }`}
        >
          <div className="mb-3 flex items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-content">
              1
            </span>
            <h2 className="khmer-safe text-base font-semibold">
              {t("paymentsChooseTenant")}
            </h2>
          </div>

          <Input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("paymentsSearchTenantPlaceholder")}
            aria-label={t("paymentsSearchTenantPlaceholder")}
            onKeyDown={preventEnterSubmit}
          />

          <div
            className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1"
            onScroll={onTenantListScroll}
          >
            {tenants.length === 0 ? (
              <EmptyState>{t("paymentsNoTenants")}</EmptyState>
            ) : (
              tenants.map((item) => {
                const active = item.tenantId === selectedId;
                return (
                  <button
                    key={item.tenantId}
                    type="button"
                    onClick={() => chooseTenant(item.tenantId)}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-base-300 hover:bg-base-200/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="khmer-safe truncate text-sm font-semibold">
                          {tenantDisplayName(item)}
                        </p>
                        <p className="khmer-safe text-xs text-base-content/65">
                          {t("paymentsRoom")} {item.roomUnit}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold tabular-nums">
                          ${item.totalOwedUsd}
                        </p>
                        {renderStatusLabel(item)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
            {loadingMore ? (
              <p className="py-2 text-center text-xs text-base-content/60">
                {t("paymentsLoadMore")}
              </p>
            ) : null}
          </div>
        </section>

        {/* Step 2: Money received */}
        <section
          className={`rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm ${
            mobileStep !== 2 ? "hidden md:block" : "block"
          }`}
        >
          <div className="mb-3 flex items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-content">
              2
            </span>
            <h2 className="khmer-safe text-base font-semibold">
              {t("paymentsMoneyReceived")}
            </h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="khmer-safe block text-xs font-medium text-base-content/75">
                {t("paymentsCashUsd")}
              </label>
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={cashUsd}
                onChange={(e) => setCashUsd(e.target.value)}
                onKeyDown={preventEnterSubmit}
                disabled={Boolean(savedReceipt)}
              />
            </div>

            <div className="space-y-1">
              <label className="khmer-safe block text-xs font-medium text-base-content/75">
                {t("paymentsCashKhr")}
              </label>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={cashKhr}
                onChange={(e) => setCashKhr(e.target.value)}
                onKeyDown={preventEnterSubmit}
                disabled={Boolean(savedReceipt)}
              />
              {cashKhrRiels > 0n && exchangeRate ? (
                <p className="text-[11px] text-base-content/60 tabular-nums">
                  ≈ ${formatUsd(cashKhrUsdCents)} (
                  {t("paymentsExchangeRateLabel", { rate: exchangeRate })})
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label className="khmer-safe block text-xs font-medium text-base-content/75">
                {t("paymentsBankUsd")}
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={bankUsd}
                  onChange={(e) => setBankUsd(e.target.value)}
                  onKeyDown={preventEnterSubmit}
                  disabled={Boolean(savedReceipt)}
                />
                {bankUsdCents > 0n ? (
                  <Input
                    type="text"
                    placeholder={t("paymentsReferenceNo")}
                    aria-label={`${t("paymentsBankUsd")} ${t("paymentsReferenceNo")}`}
                    value={bankRef}
                    onChange={(e) => setBankRef(e.target.value)}
                    onKeyDown={preventEnterSubmit}
                    disabled={Boolean(savedReceipt)}
                  />
                ) : null}
              </div>
            </div>

            <div className="space-y-1">
              <label className="khmer-safe block text-xs font-medium text-base-content/75">
                {t("paymentsKhqrUsd")}
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={khqrUsd}
                  onChange={(e) => setKhqrUsd(e.target.value)}
                  onKeyDown={preventEnterSubmit}
                  disabled={Boolean(savedReceipt)}
                />
                {khqrUsdCents > 0n ? (
                  <Input
                    type="text"
                    placeholder={t("paymentsReferenceNo")}
                    aria-label={`${t("paymentsKhqrUsd")} ${t("paymentsReferenceNo")}`}
                    value={khqrRef}
                    onChange={(e) => setKhqrRef(e.target.value)}
                    onKeyDown={preventEnterSubmit}
                    disabled={Boolean(savedReceipt)}
                  />
                ) : null}
              </div>
            </div>

            {tenant && (tryParseUsdCents(tenant.totalOwedUsd) ?? 0n) > 0n ? (
              <Button
                type="button"
                className="btn-soft btn-primary w-full khmer-safe"
                onClick={handlePaysAllInCash}
                disabled={Boolean(savedReceipt)}
              >
                {t("paymentsPaysAllCash", { amount: tenant.totalOwedUsd })}
              </Button>
            ) : null}

            <div className="space-y-1 pt-1">
              <label className="khmer-safe block text-xs font-medium text-base-content/75">
                {t("paymentsNote")}
              </label>
              <Input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={preventEnterSubmit}
                placeholder={t("paymentsNotePlaceholder")}
                disabled={Boolean(savedReceipt)}
              />
            </div>

            {warnings.map((w, idx) => (
              <Alert key={`${w.referenceNo}-${idx}`} tone="warning">
                {t("paymentsReferenceDuplicate", {
                  ref: w.referenceNo,
                  receipt: w.receiptNo,
                  date: w.paidDate,
                })}
              </Alert>
            ))}
          </div>
        </section>

        {/* Step 3: Use this money for OR Receipt after saving */}
        <section
          className={`rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm ${
            mobileStep !== 3 ? "hidden md:block" : "block"
          }`}
        >
          {savedReceipt ? (
            <ReceiptPanel
              payment={savedReceipt}
              showVoid={false}
              onClose={handleNextTenant}
              footerAction={
                <Button
                  type="button"
                  className="btn-primary w-full khmer-safe"
                  onClick={handleNextTenant}
                >
                  {t("paymentsNextTenant")}
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-content">
                  3
                </span>
                <h2 className="khmer-safe text-base font-semibold">
                  {t("paymentsUseMoneyFor")}
                </h2>
              </div>

              {splitUpdatedNotice ? (
                <Alert tone="info">{t("paymentsSplitUpdated")}</Alert>
              ) : null}

              {tenant && (tryParseUsdCents(tenant.advanceHeldUsd) ?? 0n) > 0n ? (
                <Alert tone="info">
                  {t("paymentsAdvanceBadge", { amount: tenant.advanceHeldUsd })}
                </Alert>
              ) : null}

              {tenant && tenant.openItems.length > 0 ? (
                <div className="space-y-2">
                  {tenant.openItems.map((item) => {
                    const key = `${item.useType}:${item.targetId}`;
                    const label =
                      locale === "km" && item.labelKm ? item.labelKm : item.label;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-lg border border-base-300 bg-base-200/40 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="khmer-safe truncate text-sm font-medium">
                            {label}
                          </p>
                          <p className="text-xs text-base-content/60">
                            {t("paymentsOwes", { amount: item.amountOwedUsd })}
                          </p>
                        </div>
                        <div className="w-24 shrink-0">
                          <Input
                            type="text"
                            inputMode="decimal"
                            className="input-sm text-right tabular-nums"
                            aria-label={label}
                            value={splits[key] ?? "0"}
                            onKeyDown={preventEnterSubmit}
                            onChange={(e) => {
                              setCustomSplit(true);
                              setSplitUpdatedNotice(false);
                              setSplits((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }));
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="khmer-safe rounded-lg border border-base-300 bg-base-200/30 px-3 py-2 text-xs text-base-content/70">
                  {t("paymentsNoOpenItems")}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 rounded-lg border border-base-300 bg-base-200/30 px-3 py-2">
                <div>
                  <p className="khmer-safe text-sm font-medium">
                    {t("paymentsUseAdvance")}
                  </p>
                  <p className="khmer-safe text-xs text-base-content/60">
                    {t("paymentsSavedForNext")}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">
                  ${formatUsd(advanceCents)}
                </span>
              </div>

              {error ? <Alert tone="error">{error}</Alert> : null}

              <div className="border-t border-base-300 pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="khmer-safe text-xs text-base-content/65">
                    {t("paymentsTotalReceived")}
                  </span>
                  <div className="text-right">
                    <p className="text-2xl font-bold tabular-nums">
                      ${formatUsd(totalUsdCents)}
                    </p>
                    {exchangeRate ? (
                      <p className="text-xs text-base-content/60 tabular-nums">
                        {formatKhrDisplay(totalKhrRiels)}៛
                      </p>
                    ) : null}
                  </div>
                </div>
                <Button
                  type="button"
                  className="btn-primary mt-3 w-full khmer-safe"
                  disabled={submitting || !tenant}
                  onClick={handleConfirmPayment}
                >
                  {submitting ? t("paymentsSaving") : t("paymentsConfirm")}
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Phone step navigation bar with persistent total */}
      <div className="sticky bottom-0 z-20 flex items-center justify-between gap-2 rounded-xl border border-base-300 bg-base-100 p-3 shadow-lg md:hidden">
        <div className="text-xs">
          <p className="text-base-content/65">{t("paymentsTotal")}</p>
          <p className="text-base font-bold tabular-nums">
            ${formatUsd(totalUsdCents)}
          </p>
        </div>
        <div className="flex gap-2">
          {mobileStep > 1 ? (
            <Button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setMobileStep((s) => (s === 3 ? 2 : 1))}
            >
              {t("paymentsBack")}
            </Button>
          ) : null}
          {mobileStep < 3 ? (
            <Button
              type="button"
              className="btn-primary btn-sm"
              disabled={mobileStep === 1 && !tenant}
              onClick={() => setMobileStep((s) => (s === 1 ? 2 : 3))}
            >
              {t("paymentsNext")}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Latest 3 payments */}
      <section className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
        <h2 className="khmer-safe mb-3 text-base font-semibold">
          {t("paymentsLatestPayments")}
        </h2>
        {latestPayments.length === 0 ? (
          <EmptyState>{t("paymentsEmptyTitle")}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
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
                {latestPayments.map((row) => (
                  <tr
                    key={row.id}
                    className="cursor-pointer hover:bg-base-200/50"
                    onClick={() => openLatestReceipt(row)}
                  >
                    <td>
                      <button
                        type="button"
                        className="font-medium text-primary hover:underline tabular-nums"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openLatestReceipt(row);
                        }}
                      >
                        {row.receiptNo}
                      </button>
                      <p className="text-xs text-base-content/60 tabular-nums">
                        {formatDmy(row.paidDate)}
                      </p>
                    </td>
                    <td>
                      <p className="khmer-safe font-medium">
                        {locale === "km" && row.tenantNameKm
                          ? row.tenantNameKm
                          : row.tenantName}
                      </p>
                      {row.roomUnit ? (
                        <p className="khmer-safe text-xs text-base-content/60">
                          {t("paymentsRoom")} {row.roomUnit}
                        </p>
                      ) : null}
                    </td>
                    <td className="khmer-safe text-sm">
                      {row.useSummary.length > 0
                        ? row.useSummary.join(", ")
                        : row.uses
                            .map((u) =>
                              u === "invoice"
                                ? t("paymentsUseInvoice")
                                : u === "security_deposit"
                                  ? t("paymentsUseDeposit")
                                  : t("paymentsUseAdvance"),
                            )
                            .join(", ")}
                    </td>
                    <td>
                      <Badge tone={methodBadgeTone(row.displayMethod)}>
                        {row.displayMethod === "cash"
                          ? t("paymentsMethodCash")
                          : row.displayMethod === "bank"
                            ? t("paymentsMethodBank")
                            : row.displayMethod === "khqr"
                              ? t("paymentsMethodKhqr")
                              : t("paymentsMethodMixed")}
                      </Badge>
                      {row.referenceSummary ? (
                        <p className="mt-0.5 text-xs text-base-content/60">
                          {row.referenceSummary}
                        </p>
                      ) : null}
                    </td>
                    <td className="text-right font-semibold tabular-nums">
                      ${row.totalUsd}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal/drawer for inspecting a latest payment receipt (no void on desk) */}
      {viewingReceipt ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewingReceipt(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-base-300 bg-base-100 p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ReceiptPanel
              payment={viewingReceipt}
              showVoid={false}
              onClose={() => setViewingReceipt(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
