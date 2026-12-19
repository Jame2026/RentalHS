"use client";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { currencies } from "@/shared/constants/currencies";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import { localDate } from "@/shared/utils/date";
import { Modal } from "@/frontend/components/ui/Modal";
import { Alert } from "@/frontend/components/ui/Alert";
import { ledgerApi, LedgerApiError } from "../api/tenant-ledger.api";
import { ledgerKeys, useLedgerSummary } from "../hooks/useLedgerSummary";
import type { RecordPaymentInput } from "../types/tenant-ledger.types";
import { formatLedgerDate, formatLedgerMoney } from "../utils/ledger-format";

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

type Form = Omit<RecordPaymentInput, "requestKey" | "invoiceIds">;

const amountPattern = { USD: /^\d{1,12}(\.\d{1,2})?$/, KHR: /^\d{1,12}$/ };

// Records a payment for the tenant whose ledger is open. The server
// allocates it, issues the receipt and posts the ledger credit in one
// transaction; the request key makes a double submit harmless.
export function LedgerPaymentModal({
  tenantId,
  onClose,
}: {
  tenantId: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const client = useQueryClient();
  const summary = useLedgerSummary(tenantId, {
    from: "",
    to: "",
    currency: "",
  });
  const [requestKey] = useState(() => crypto.randomUUID());
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Form>({
    defaultValues: {
      tenantId,
      amount: "",
      currency: "USD",
      method: "cash",
      date: localDate(),
      reference: "",
      notes: "",
    },
  });
  const currency = useWatch({ control, name: "currency" });
  const mutation = useMutation({
    mutationFn: (form: Form) =>
      ledgerApi.recordPayment({
        ...form,
        amount: form.amount.trim(),
        reference: form.reference?.trim() || undefined,
        notes: form.notes?.trim() || undefined,
        requestKey,
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ledgerKeys.all(tenantId) }),
  });
  const data = summary.data;
  const outstanding = (data?.outstanding ?? []).filter(
    (invoice) => invoice.currency === currency,
  );
  const result = mutation.data;
  const status =
    mutation.error instanceof LedgerApiError ? mutation.error.status : 0;
  const field = "input h-10 w-full";
  return (
    <Modal title={t("ledgerPayTitle")} onClose={onClose} className="max-w-xl">
      {data && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-secondary-text">{t("ledgerPayTenant")}</dt>
          <dd className="font-medium khmer-safe">
            {data.tenant.name} · {data.tenant.code}
          </dd>
          <dt className="text-secondary-text">{t("ledgerProperty")}</dt>
          <dd className="khmer-safe">
            {[data.tenant.property, data.tenant.room]
              .filter(Boolean)
              .join(" · ") || "—"}
          </dd>
          <dt className="text-secondary-text">{t("ledgerPayBalance")}</dt>
          <dd className="font-semibold tabular-nums">
            {formatLedgerMoney(data.totals.endingMinor, data.totals.currency)}
          </dd>
        </dl>
      )}
      {result ? (
        <div className="grid gap-3">
          <Alert tone="success">
            {data?.sample
              ? t("ledgerPayDemo")
              : result.duplicate
                ? t("ledgerPayDuplicate", { number: result.number })
                : t("ledgerPaySaved", {
                    number: result.number,
                    receipt: result.receipt,
                  })}
            {result.advanceMinor !== "0" &&
              " " +
                t("ledgerPayAdvance", {
                  amount: formatLedgerMoney(
                    result.advanceMinor,
                    result.currency,
                  ),
                })}
          </Alert>
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-primary btn-sm h-10"
              onClick={onClose}
            >
              {t("ledgerClose")}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="grid gap-4"
          noValidate
          onSubmit={handleSubmit((form) => mutation.mutate(form))}
        >
          <div className="grid gap-1 text-sm">
            <span className="font-medium">{t("ledgerPayOutstanding")}</span>
            {outstanding.length ? (
              <ul className="grid gap-1 rounded-lg border border-base-300 p-2">
                {outstanding.map((invoice) => (
                  <li
                    key={invoice.id}
                    className="flex justify-between gap-3 tabular-nums"
                  >
                    <span>
                      {invoice.number} · {formatLedgerDate(invoice.dueDate)}
                    </span>
                    <span className="font-semibold">
                      {formatLedgerMoney(invoice.dueMinor, invoice.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-secondary-text khmer-safe">
                {t("ledgerPayNoOutstanding")}
              </p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              {t("ledgerPayAmount")}
              <input
                className={`${field} tabular-nums ${errors.amount ? "input-error" : ""}`}
                inputMode="decimal"
                aria-invalid={!!errors.amount}
                {...register("amount", {
                  validate: (value) =>
                    amountPattern[currency].test(value.trim()) &&
                    !/^0+(\.0+)?$/.test(value.trim()),
                })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              {t("ledgerCurrency")}
              <select className="select h-10 w-full" {...register("currency")}>
                {currencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              {t("ledgerPayMethod")}
              <select className="select h-10 w-full" {...register("method")}>
                {ledgerPaymentMethods.map((method) => (
                  <option key={method} value={method}>
                    {capitalize(t("ledgerMethod_" + method))}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              {t("ledgerPayDate")}
              <input
                type="date"
                className={`${field} ${errors.date ? "input-error" : ""}`}
                max={localDate()}
                {...register("date", { required: true })}
              />
            </label>
            <label className="grid gap-1 text-sm sm:col-span-2">
              {t("ledgerPayReference")}
              <input
                className={field}
                maxLength={64}
                {...register("reference")}
              />
            </label>
            <label className="grid gap-1 text-sm sm:col-span-2">
              {t("ledgerPayNotes")}
              <textarea
                className="textarea w-full"
                rows={2}
                maxLength={500}
                {...register("notes")}
              />
            </label>
          </div>
          <p className="text-xs text-secondary-text khmer-safe">
            {t("ledgerPayEvidence")}: {t("ledgerPayEvidenceSoon")}
          </p>
          <p className="text-xs text-secondary-text khmer-safe">
            {t("ledgerPayCurrencyNote")}
          </p>
          {errors.amount && <Alert>{t("ledgerPayAmountInvalid")}</Alert>}
          {mutation.isError && (
            <Alert>
              {status === 409
                ? t("ledgerPayConflict")
                : status === 403 || status === 404
                  ? t("ledgerPayDenied")
                  : status === 0
                    ? t("ledgerNetworkError")
                    : t("ledgerLoadError")}
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-sm h-10" onClick={onClose}>
              {t("ledgerClose")}
            </button>
            <button
              type="submit"
              className="btn btn-payment btn-sm h-10"
              disabled={
                mutation.isPending || data?.capabilities.recordPayment === false
              }
            >
              {mutation.isPending ? t("ledgerPaySaving") : t("ledgerPaySubmit")}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
