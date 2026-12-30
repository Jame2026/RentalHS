"use client";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { currencies } from "@/shared/constants/currencies";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import { localDate } from "@/shared/utils/date";
import { Modal } from "@/frontend/components/ui/Modal";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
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
            <FormField
              label={t("ledgerPayAmount")}
              error={errors.amount && t("ledgerPayAmountInvalid")}
            >
              {(control) => (
                <Input
                  required
                  className="tabular-nums"
                  inputMode="decimal"
                  autoComplete="off"
                  {...control}
                  {...register("amount", {
                    validate: (value) =>
                      amountPattern[currency].test(value.trim()) &&
                      !/^0+(\.0+)?$/.test(value.trim()),
                  })}
                />
              )}
            </FormField>
            <FormField label={t("ledgerCurrency")}>
              {(control) => (
                <Select
                  className="w-full"
                  {...control}
                  {...register("currency")}
                >
                  {currencies.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label={t("ledgerPayMethod")}>
              {(control) => (
                <Select className="w-full" {...control} {...register("method")}>
                  {ledgerPaymentMethods.map((method) => (
                    <option key={method} value={method}>
                      {capitalize(t("ledgerMethod_" + method))}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              label={t("ledgerPayDate")}
              error={errors.date && t("fieldDate")}
            >
              {(fieldProps) => (
                <Controller
                  control={control}
                  name="date"
                  rules={{ required: true }}
                  render={({ field: { value, onChange } }) => (
                    <DateSelect
                      id={fieldProps.id}
                      value={value}
                      onChange={onChange}
                      maxYear={Number(localDate().slice(0, 4))}
                    />
                  )}
                />
              )}
            </FormField>
            <FormField
              className="sm:col-span-2"
              label={t("ledgerPayReference")}
            >
              {(control) => (
                <Input
                  maxLength={64}
                  autoComplete="off"
                  {...control}
                  {...register("reference")}
                />
              )}
            </FormField>
            <FormField className="sm:col-span-2" label={t("ledgerPayNotes")}>
              {(control) => (
                <textarea
                  className="textarea w-full"
                  rows={2}
                  maxLength={500}
                  {...control}
                  {...register("notes")}
                />
              )}
            </FormField>
          </div>
          <p className="text-xs text-secondary-text khmer-safe">
            {t("ledgerPayEvidence")}: {t("ledgerPayEvidenceSoon")}
          </p>
          <p className="text-xs text-secondary-text khmer-safe">
            {t("ledgerPayCurrencyNote")}
          </p>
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
