"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import type {
  PaymentDetail,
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

function newRequestKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `pay-${crypto.randomUUID()}`;
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export type PaymentFormProps = {
  exchangeRate: string | null;
  today: string;
  locale: string;
  onSuccess: (payment: PaymentDetail, warnings: ReferenceDuplicateWarning[]) => void;
  onClose?: () => void;
  initialTenantId?: string;
};

export function PaymentForm({
  exchangeRate,
  today,
  locale,
  onSuccess,
  onClose,
  initialTenantId,
}: PaymentFormProps) {
  const t = useTranslations();
  const [tenants, setTenants] = useState<PaymentTenantOption[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(true);
  const [tenantQuery, setTenantQuery] = useState("");
  const [selectedTenantId, setSelectedTenantId] = useState(initialTenantId ?? "");

  const [cashUsd, setCashUsd] = useState("");
  const [cashKhr, setCashKhr] = useState("");
  const [bankUsd, setBankUsd] = useState("");
  const [bankRef, setBankRef] = useState("");
  const [khqrUsd, setKhqrUsd] = useState("");
  const [khqrRef, setKhqrRef] = useState("");
  const [note, setNote] = useState("");

  const [splits, setSplits] = useState<Record<string, string>>({});
  const [customSplit, setCustomSplit] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<ReferenceDuplicateWarning[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const requestKeyRef = useRef<string>(newRequestKey());

  async function loadTenants(query = "") {
    setLoadingTenants(true);
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
      const res = await fetch(`/api/v1/payments/tenants${qs}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed");
      const json = (await res.json()) as { tenants: PaymentTenantOption[] };
      setTenants(json.tenants);
      setSelectedTenantId((prev) => {
        if (prev && json.tenants.some((x) => x.tenantId === prev)) return prev;
        return json.tenants[0]?.tenantId ?? "";
      });
    } catch {
      setTenants([]);
    } finally {
      setLoadingTenants(false);
    }
  }

  useEffect(() => {
    void loadTenants();
  }, []);

  const filteredTenants = useMemo(() => {
    const q = tenantQuery.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (item) =>
        item.tenantName.toLowerCase().includes(q) ||
        (item.tenantNameKm?.toLowerCase().includes(q) ?? false) ||
        item.roomUnit.toLowerCase().includes(q) ||
        (item.phone?.toLowerCase().includes(q) ?? false),
    );
  }, [tenants, tenantQuery]);

  const tenant = useMemo(
    () => tenants.find((item) => item.tenantId === selectedTenantId) ?? null,
    [tenants, selectedTenantId],
  );

  // Exact BigInt preview totals
  const cashUsdCents = tryParseUsdCents(cashUsd) ?? 0n;
  const cashKhrRiels = tryParseKhrRiel(cashKhr) ?? 0n;
  const cashKhrUsdCents = khrToUsdCents(cashKhrRiels, exchangeRate);
  const bankUsdCents = tryParseUsdCents(bankUsd) ?? 0n;
  const khqrUsdCents = tryParseUsdCents(khqrUsd) ?? 0n;
  const totalUsdCents =
    cashUsdCents + cashKhrUsdCents + bankUsdCents + khqrUsdCents;
  const totalKhrRiels = usdCentsToKhr(totalUsdCents, exchangeRate);

  // Auto-apply default split order until staff edits a split field
  useEffect(() => {
    if (!tenant || customSplit) return;
    setSplits(computeDefaultSplit(totalUsdCents, tenant.openItems));
  }, [tenant, totalUsdCents, customSplit]);

  // Check duplicate reference warnings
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
            const data = (await res.json()) as {
              warnings: ReferenceDuplicateWarning[];
            };
            found.push(...data.warnings);
          }
        } catch {
          // ignore network warning check failures
        }
      }
      if (active) setWarnings(found);
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [bankUsdCents, bankRef, khqrUsdCents, khqrRef]);

  const allocatedCents = useMemo(() => {
    if (!tenant) return 0n;
    return tenant.openItems.reduce((sum, item) => {
      const val = splits[`${item.useType}:${item.targetId}`] ?? "0";
      return sum + (tryParseUsdCents(val) ?? 0n);
    }, 0n);
  }, [tenant, splits]);

  const advanceCents =
    totalUsdCents > allocatedCents ? totalUsdCents - allocatedCents : 0n;

  function resetForm() {
    setCashUsd("");
    setCashKhr("");
    setBankUsd("");
    setBankRef("");
    setKhqrUsd("");
    setKhqrRef("");
    setNote("");
    setSplits({});
    setCustomSplit(false);
    setError(null);
    setWarnings([]);
    requestKeyRef.current = newRequestKey();
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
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
      const owedCents = tryParseUsdCents(item.amountOwedUsd) ?? 0n;
      if (cents > owedCents) {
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
        warnings?: ReferenceDuplicateWarning[];
      };

      if (!res.ok) {
        if (json.error === "CONFLICT" && json.staleItems?.length) {
          setError(t("paymentsBalanceChanged"));
          await loadTenants();
          setCustomSplit(false);
        } else {
          setError(json.message ?? t("paymentsLoadError"));
        }
        return;
      }

      if (json.payment) {
        const saved = json.payment;
        const serverWarnings = json.warnings ?? [];
        resetForm();
        await loadTenants();
        onSuccess(saved, serverWarnings);
      }
    } catch {
      setError(t("paymentsLoadError"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="khmer-safe text-base font-semibold">
          {t("paymentsRecordPayment")}
        </h2>
        {onClose ? (
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onClose}
            aria-label={t("paymentsClose")}
          >
            {t("paymentsClose")}
          </button>
        ) : null}
      </div>

      {/* 1. Tenant selector (searchable) */}
      <div className="space-y-1.5">
        <label className="khmer-safe block text-xs font-medium text-base-content/75">
          {t("paymentsTenant")}
        </label>
        <Input
          type="search"
          value={tenantQuery}
          onChange={(e) => setTenantQuery(e.target.value)}
          placeholder={t("paymentsSearchTenantPlaceholder")}
          aria-label={t("paymentsSearchTenantPlaceholder")}
        />
        <select
          className="select select-bordered select-sm w-full khmer-safe"
          value={selectedTenantId}
          onChange={(e) => {
            setSelectedTenantId(e.target.value);
            setCustomSplit(false);
            setError(null);
          }}
          disabled={loadingTenants || filteredTenants.length === 0}
          aria-label={t("paymentsTenant")}
        >
          {filteredTenants.length === 0 ? (
            <option value="">{t("paymentsNoTenants")}</option>
          ) : (
            filteredTenants.map((item) => {
              const displayName =
                locale === "km" && item.tenantNameKm
                  ? item.tenantNameKm
                  : item.tenantName;
              return (
                <option key={item.tenantId} value={item.tenantId}>
                  {item.roomUnit} · {displayName} · ${item.totalOwedUsd}
                </option>
              );
            })
          )}
        </select>
      </div>

      {/* 2. Money received */}
      <div className="space-y-2.5">
        <h3 className="khmer-safe text-sm font-semibold">
          {t("paymentsMoneyReceived")}
        </h3>

        <div className="space-y-1">
          <label className="khmer-safe block text-xs text-base-content/70">
            {t("paymentsCashUsd")}
          </label>
          <Input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={cashUsd}
            onChange={(e) => {
              setCashUsd(e.target.value);
              setCustomSplit(false);
            }}
          />
        </div>

        <div className="space-y-1">
          <label className="khmer-safe block text-xs text-base-content/70">
            {t("paymentsCashKhr")}
          </label>
          <Input
            type="text"
            inputMode="numeric"
            placeholder="0"
            value={cashKhr}
            onChange={(e) => {
              setCashKhr(e.target.value);
              setCustomSplit(false);
            }}
          />
          {cashKhrRiels > 0n && exchangeRate ? (
            <p className="text-[11px] text-base-content/60">
              ≈ ${formatUsd(cashKhrUsdCents)} ({t("paymentsExchangeRateLabel", { rate: exchangeRate })})
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label className="khmer-safe block text-xs text-base-content/70">
            {t("paymentsBankUsd")}
          </label>
          <Input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={bankUsd}
            onChange={(e) => {
              setBankUsd(e.target.value);
              setCustomSplit(false);
            }}
          />
          {bankUsdCents > 0n ? (
            <Input
              type="text"
              placeholder={t("paymentsReferenceNo")}
              aria-label={`${t("paymentsBankUsd")} ${t("paymentsReferenceNo")}`}
              value={bankRef}
              onChange={(e) => setBankRef(e.target.value)}
              required
            />
          ) : null}
        </div>

        <div className="space-y-1">
          <label className="khmer-safe block text-xs text-base-content/70">
            {t("paymentsKhqrUsd")}
          </label>
          <Input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={khqrUsd}
            onChange={(e) => {
              setKhqrUsd(e.target.value);
              setCustomSplit(false);
            }}
          />
          {khqrUsdCents > 0n ? (
            <Input
              type="text"
              placeholder={t("paymentsReferenceNo")}
              aria-label={`${t("paymentsKhqrUsd")} ${t("paymentsReferenceNo")}`}
              value={khqrRef}
              onChange={(e) => setKhqrRef(e.target.value)}
              required
            />
          ) : null}
        </div>
        <p className="khmer-safe text-[11px] text-base-content/55">
          {t("paymentsKhqrNote")}
        </p>
      </div>

      {/* Duplicate reference warnings */}
      {warnings.map((w, idx) => (
        <Alert key={`${w.referenceNo}-${idx}`} tone="warning">
          {t("paymentsReferenceDuplicate", {
            ref: w.referenceNo,
            receipt: w.receiptNo,
            date: w.paidDate,
          })}
        </Alert>
      ))}

      {/* 3. Use this money for */}
      <div className="space-y-2">
        <h3 className="khmer-safe text-sm font-semibold">
          {t("paymentsUseMoneyFor")}
        </h3>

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
                    <p className="khmer-safe truncate text-xs font-medium">
                      {label}
                    </p>
                    <p className="text-[11px] text-base-content/60">
                      {t("paymentsOwes", { amount: item.amountOwedUsd })}
                    </p>
                  </div>
                  <div className="w-24 shrink-0">
                    <Input
                      type="text"
                      inputMode="decimal"
                      className="input-sm text-right tabular-nums"
                      value={splits[key] ?? "0"}
                      aria-label={label}
                      onChange={(e) => {
                        setCustomSplit(true);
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

        {advanceCents > 0n ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2">
            <div className="min-w-0">
              <p className="khmer-safe text-xs font-medium text-success">
                {t("paymentsUseAdvance")}
              </p>
              <p className="khmer-safe text-[11px] text-base-content/65">
                {t("paymentsSavedForNext")}
              </p>
            </div>
            <span className="text-sm font-semibold tabular-nums text-success">
              ${formatUsd(advanceCents)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Note */}
      <div className="space-y-1">
        <label className="khmer-safe block text-xs text-base-content/70">
          {t("paymentsNote")}
        </label>
        <Input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("paymentsNotePlaceholder")}
        />
      </div>

      {/* Errors */}
      {error ? <Alert tone="error">{error}</Alert> : null}

      {/* 4. Totals & Confirm */}
      <div className="border-t border-base-300 pt-3">
        <div className="flex items-baseline justify-between">
          <span className="khmer-safe text-xs text-base-content/65">
            {t("paymentsTotal")}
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
          type="submit"
          className="btn-primary mt-3 w-full khmer-safe"
          disabled={submitting || !tenant}
        >
          {submitting ? t("paymentsSaving") : t("paymentsConfirm")}
        </Button>
      </div>
    </form>
  );
}
