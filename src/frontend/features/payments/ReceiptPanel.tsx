"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import type { PaymentDetail } from "@/shared/types/payment.types";

type PrintMode = "en" | "km" | "both";

function printReceiptWindow(payment: PaymentDetail, mode: PrintMode) {
  const showEn = mode === "en" || mode === "both";
  const showKm = mode === "km" || mode === "both";
  const label = (en: string, km: string) =>
    [showEn ? en : "", showKm ? km : ""].filter(Boolean).join(" / ");
  const dateObj = new Date(payment.paidAt);
  const dateStr = payment.paidDate;
  const timeStr = dateObj.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Phnom_Penh",
  });
  const khrFormatted = Number(payment.totalKhr || "0").toLocaleString("en-US");
  const esc = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const methodsHtml = payment.methods
    .map(
      (m) => `
      <tr>
        <td>${esc(m.method.toUpperCase())}${m.referenceNo ? ` (${esc(m.referenceNo)})` : ""}</td>
        <td style="text-align:right">${esc(m.currency === "KHR" ? `${Number(m.amount).toLocaleString("en-US")}៛` : `$${m.amount}`)}</td>
        <td style="text-align:right">$${esc(m.amountUsd)}</td>
      </tr>`,
    )
    .join("");

  const allocHtml = payment.allocations
    .map((a) => {
      const name =
        a.useType === "invoice"
          ? `${label("Invoice", "វិក្កយបត្រ")}${a.invoiceNumber ? ` ${a.invoiceNumber}` : ""}`
          : a.useType === "security_deposit"
            ? label("Security deposit", "ប្រាក់កក់")
            : label("Advance payment", "ប្រាក់បង់មុន");
      return `<tr><td>${esc(name)}</td><td style="text-align:right">$${esc(a.amountUsd)}</td></tr>`;
    })
    .join("");

  const win = window.open("", "_blank", "width=460,height=680");
  if (!win) return;
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(payment.receiptNo)}</title>
  <style>
    body { font-family: system-ui, "Noto Sans Khmer", sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .muted { color: #555; font-size: 12px; }
    .total { font-size: 24px; font-weight: 700; margin: 12px 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th, td { border-bottom: 1px solid #e5e7eb; padding: 6px 0; text-align: left; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; background: #fee2e2; color: #b91c1c; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <h1>${esc(label("Payment Receipt", "បង្កាន់ដៃបង់ប្រាក់"))}</h1>
  <div class="muted">${esc(label("Receipt", "បង្កាន់ដៃ"))}: <strong>${esc(payment.receiptNo)}</strong> ${payment.status === "voided" ? `<span class="badge">${esc(label("VOIDED", "មោឃៈ"))}</span>` : ""}</div>
  <div class="muted">${esc(dateStr)} ${esc(timeStr)} (Asia/Phnom_Penh)</div>
  <hr />
  <div><strong>${esc(payment.tenantName)}</strong>${payment.tenantNameKm ? ` / ${esc(payment.tenantNameKm)}` : ""}</div>
  ${payment.roomUnit ? `<div class="muted">${esc(label("Room", "បន្ទប់"))}: ${esc(payment.roomUnit)}</div>` : ""}
  <div class="total">$${esc(payment.totalUsd)}</div>
  ${payment.exchangeRate ? `<div class="muted">${esc(khrFormatted)}៛ ($1 = ${esc(payment.exchangeRate)}៛)</div>` : ""}
  <h3>${esc(label("Money received", "ប្រាក់ដែលបានទទួល"))}</h3>
  <table>${methodsHtml}</table>
  <h3>${esc(label("Use this money for", "ប្រើប្រាក់នេះសម្រាប់"))}</h3>
  <table>${allocHtml}</table>
  <p class="muted" style="margin-top:16px">${esc(label("Recorded by", "កត់ត្រាដោយ"))}: ${esc(payment.recordedByName ?? "—")}</p>
  <button onclick="window.print()" style="margin-top:12px;padding:6px 14px;">Print</button>
</body>
</html>`);
  win.document.close();
}

export function ReceiptPanel({
  payment,
  onClose,
  onVoided,
  showVoid = true,
  footerAction,
}: {
  payment: PaymentDetail;
  onClose: () => void;
  onVoided?: (updated: PaymentDetail) => void;
  showVoid?: boolean;
  footerAction?: ReactNode;
}) {
  const t = useTranslations();
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [reason, setReason] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timeStr = new Date(payment.paidAt).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Phnom_Penh",
  });
  const khrFormatted = Number(payment.totalKhr || "0").toLocaleString("en-US");

  async function handleConfirmVoid() {
    if (reason.trim().length < 2) {
      setError(t("paymentsVoidReasonPlaceholder"));
      return;
    }
    setError(null);
    setVoiding(true);
    try {
      const res = await fetch(`/api/v1/payments/${encodeURIComponent(payment.id)}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        blockingInvoices?: { invoiceNumber: string }[];
      } & PaymentDetail;
      if (!res.ok) {
        if (json.blockingInvoices?.length) {
          setError(
            t("paymentsVoidBlocked", {
              invoices: json.blockingInvoices.map((i) => i.invoiceNumber).join(", "),
            }),
          );
        } else {
          setError(json.message ?? t("paymentsLoadError"));
        }
        return;
      }
      setShowVoidForm(false);
      setReason("");
      onVoided?.(json);
    } catch {
      setError(t("paymentsLoadError"));
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="khmer-safe text-base font-semibold">
            {t("paymentsReceiptTitle")}
          </h2>
          <p className="text-xs font-medium text-primary tabular-nums">
            {payment.receiptNo}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={onClose}
          aria-label={t("paymentsClose")}
        >
          {t("paymentsClose")}
        </button>
      </div>

      <div className="flex items-center gap-2">
        <Badge tone={payment.status === "voided" ? "error" : "success"}>
          {payment.status === "voided"
            ? t("paymentsStatusVoided")
            : t("paymentsStatusPaid")}
        </Badge>
      </div>

      <div className="rounded-lg border border-base-300 bg-base-200/40 p-3">
        <p
          className={`text-2xl font-bold tabular-nums ${
            payment.status === "voided" ? "line-through text-base-content/50" : ""
          }`}
        >
          ${payment.totalUsd}
        </p>
        {payment.exchangeRate ? (
          <p className="text-xs text-base-content/65 tabular-nums">
            {khrFormatted}៛ · {t("paymentsExchangeRateLabel", { rate: payment.exchangeRate })}
          </p>
        ) : null}
      </div>

      <div className="space-y-1 text-xs">
        <div className="flex justify-between gap-2">
          <span className="khmer-safe text-base-content/65">{t("paymentsTenant")}</span>
          <span className="font-medium text-right">
            {payment.tenantName}
            {payment.roomUnit ? ` (${payment.roomUnit})` : ""}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="khmer-safe text-base-content/65">{t("paymentsDate")}</span>
          <span className="tabular-nums">{payment.paidDate}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="khmer-safe text-base-content/65">{t("paymentsTime")}</span>
          <span className="tabular-nums">{timeStr}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="khmer-safe text-base-content/65">{t("paymentsRecordedBy")}</span>
          <span>{payment.recordedByName ?? "—"}</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <h3 className="khmer-safe text-xs font-semibold uppercase tracking-wide text-base-content/65">
          {t("paymentsMoneyReceived")}
        </h3>
        <div className="space-y-1">
          {payment.methods.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded border border-base-300 px-2.5 py-1.5 text-xs"
            >
              <div>
                <p className="font-medium">
                  {m.method === "cash"
                    ? t("paymentsMethodCash")
                    : m.method === "khqr"
                      ? t("paymentsMethodKhqr")
                      : t("paymentsMethodBank")}{" "}
                  ({m.currency})
                </p>
                {m.referenceNo ? (
                  <p className="text-[11px] text-base-content/60">
                    {t("paymentsReferenceNo")}: {m.referenceNo}
                  </p>
                ) : null}
              </div>
              <div className="text-right tabular-nums">
                <p className="font-medium">
                  {m.currency === "KHR"
                    ? `${Number(m.amount).toLocaleString("en-US")}៛`
                    : `$${m.amount}`}
                </p>
                {m.currency === "KHR" ? (
                  <p className="text-[11px] text-base-content/60">${m.amountUsd}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <h3 className="khmer-safe text-xs font-semibold uppercase tracking-wide text-base-content/65">
          {t("paymentsUseMoneyFor")}
        </h3>
        <div className="space-y-1">
          {payment.allocations.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-2 rounded border border-base-300 px-2.5 py-1.5 text-xs"
            >
              <span className="khmer-safe">
                {a.useType === "invoice"
                  ? `${t("paymentsUseInvoice")}${a.invoiceNumber ? ` · ${a.invoiceNumber}` : ""}`
                  : a.useType === "security_deposit"
                    ? t("paymentsUseDeposit")
                    : t("paymentsUseAdvance")}
              </span>
              <span className="font-medium tabular-nums">${a.amountUsd}</span>
            </div>
          ))}
        </div>
      </div>

      {payment.note ? (
        <div className="text-xs text-base-content/75">
          <span className="font-medium">{t("paymentsNote")}:</span> {payment.note}
        </div>
      ) : null}

      {payment.status === "voided" ? (
        <Alert tone="error">
          <p className="font-medium">
            {t("paymentsVoidedBy")}: {payment.voidedByName ?? "—"}
          </p>
          <p>
            {t("paymentsVoidReason")}: {payment.voidReason ?? "—"}
          </p>
        </Alert>
      ) : null}

      {/* Print receipt (EN / KM / Both) */}
      <div className="space-y-1.5 border-t border-base-300 pt-3">
        <p className="khmer-safe text-xs font-medium text-base-content/70">
          {t("paymentsPrintReceipt")}
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          <Button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => printReceiptWindow(payment, "en")}
          >
            {t("paymentsPrintEn")}
          </Button>
          <Button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => printReceiptWindow(payment, "km")}
          >
            {t("paymentsPrintKm")}
          </Button>
          <Button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => printReceiptWindow(payment, "both")}
          >
            {t("paymentsPrintBoth")}
          </Button>
        </div>
      </div>

      {/* Void controls (Owner/Admin & Manager only) */}
      {showVoid && payment.canVoid ? (
        <div className="space-y-2 border-t border-base-300 pt-3">
          {payment.blockingInvoices.length > 0 ? (
            <Alert tone="warning">
              {t("paymentsVoidBlocked", {
                invoices: payment.blockingInvoices
                  .map((i) => i.invoiceNumber)
                  .join(", "),
              })}
            </Alert>
          ) : null}

          {!showVoidForm ? (
            <Button
              type="button"
              className="btn-ghost w-full border-error/40 text-error hover:bg-error/10 khmer-safe"
              onClick={() => {
                setShowVoidForm(true);
                setError(null);
              }}
            >
              {t("paymentsVoid")}
            </Button>
          ) : (
            <div className="space-y-2 rounded-lg border border-error/40 bg-error/5 p-3">
              <p className="khmer-safe text-xs font-semibold text-error">
                {t("paymentsVoidTitle", { receipt: payment.receiptNo })}
              </p>
              <p className="khmer-safe text-[11px] text-base-content/70">
                {t("paymentsVoidConfirmBody")}
              </p>
              <Input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("paymentsVoidReasonPlaceholder")}
                aria-label={t("paymentsVoidReasonLabel")}
              />
              {error ? <Alert tone="error">{error}</Alert> : null}
              <div className="flex gap-2">
                <Button
                  type="button"
                  className="btn-ghost btn-sm flex-1"
                  onClick={() => {
                    setShowVoidForm(false);
                    setError(null);
                  }}
                >
                  {t("paymentsVoidCancel")}
                </Button>
                <Button
                  type="button"
                  className="btn-error btn-sm flex-1"
                  disabled={voiding}
                  onClick={handleConfirmVoid}
                >
                  {t("paymentsVoidConfirm")}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {footerAction ? (
        <div className="border-t border-base-300 pt-3">{footerAction}</div>
      ) : null}
    </div>
  );
}
