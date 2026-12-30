"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { DepositSettlement } from "@/shared/schemas/deposit.schema";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import type {
  DepositActionResult,
  DepositDetail,
} from "@/shared/types/deposit.types";
import { localDate } from "@/shared/utils/date";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { depositErrorKey, depositsApi } from "../api/deposits.api";
import { parseTyped, smaller, toTyped } from "./deposit-amount";
import { DepositFacts, DepositLoading, useDeposit } from "./DepositFacts";
import { settlements, type SettlementType } from "./settlements";

type Props = {
  onClose: () => void;
  onSaved: (result: DepositActionResult) => void;
};

export function SettleDepositModal({
  id,
  type,
  ...props
}: Props & { id: string; type: SettlementType }) {
  const t = useTranslations();
  const query = useDeposit(id);
  const { label } = settlements.find((item) => item.type === type)!;
  return (
    <Modal title={t(label)} onClose={props.onClose} className="max-w-xl">
      {query.data ? (
        <SettleForm deposit={query.data} type={type} {...props} />
      ) : (
        <DepositLoading
          failed={query.isError}
          onRetry={() => void query.refetch()}
          onClose={props.onClose}
        />
      )}
    </Modal>
  );
}

type Form = {
  invoiceId: string;
  amount: string;
  date: string;
  method: (typeof ledgerPaymentMethods)[number];
  reference: string;
  reason: string;
};

function SettleForm({
  deposit,
  type,
  onClose,
  onSaved,
}: Props & { deposit: DepositDetail; type: SettlementType }) {
  const t = useTranslations();
  const { currency, invoices, remainingMinor } = deposit;
  const money = (minor: string | bigint) => formatLedgerMoney(minor, currency);
  const [requestKey] = useState(() => crypto.randomUUID());
  // The reviewed values; set while asking for confirmation.
  const [review, setReview] = useState<Form | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<Form>({
    defaultValues: {
      invoiceId: invoices[0]?.id ?? "",
      amount:
        type === "applied" && invoices[0]
          ? toTyped(smaller(invoices[0].dueMinor, remainingMinor), currency)
          : "",
      date: localDate(),
      method: "cash",
      reference: "",
      reason: "",
    },
  });
  const invoiceId = useWatch({ control, name: "invoiceId" });
  const invoice = invoices.find((row) => row.id === invoiceId);
  const limit =
    type === "applied" && invoice
      ? smaller(invoice.dueMinor, remainingMinor)
      : remainingMinor;
  const save = useMutation({
    mutationFn: ({ amount, date, method, reference, reason }: Form) => {
      const base = { amount: amount.trim(), date, requestKey };
      const input: DepositSettlement =
        type === "applied"
          ? { type, ...base, invoiceId }
          : type === "refunded"
            ? { type, ...base, method, reference: reference.trim() }
            : { type, ...base, reason: reason.trim() };
      return depositsApi.settle(deposit.id, input);
    },
    onSuccess: onSaved,
  });

  if (type === "applied" && !invoices.length)
    return (
      <>
        <DepositFacts deposit={deposit} />
        <Alert tone="info">{t("depNoInvoices")}</Alert>
        <div className="flex justify-end">
          <Button onClick={onClose}>{t("ledgerClose")}</Button>
        </div>
      </>
    );

  if (review) {
    const amount = parseTyped(review.amount, currency) ?? 0n;
    return (
      <>
        <DepositFacts deposit={deposit} />
        <p className="khmer-safe">
          {t("depConfirm_" + type, {
            amount: money(amount),
            tenant: deposit.tenant,
            invoice: invoice?.number ?? "",
          })}
        </p>
        <dl className="flex justify-between gap-3 border-t border-base-300 pt-3 text-sm">
          <dt className="khmer-safe">{t("depAfter")}</dt>
          <dd className="font-semibold tabular-nums">
            {money(BigInt(remainingMinor) - amount)}
          </dd>
        </dl>
        {save.error && <Alert>{t(depositErrorKey(save.error))}</Alert>}
        <div className="flex justify-end gap-2">
          <Button
            disabled={save.isPending}
            onClick={() => {
              save.reset();
              setReview(null);
            }}
          >
            {t("depBack")}
          </Button>
          <Button
            autoFocus
            className={type === "forfeited" ? "btn-error" : "btn-primary"}
            disabled={save.isPending}
            onClick={() => save.mutate(review)}
          >
            {t("depConfirm")}
          </Button>
        </div>
      </>
    );
  }

  const amountError =
    errors.amount &&
    (errors.amount.type === "limit"
      ? t("depAmountLimit", { amount: money(limit) })
      : t(currency === "KHR" ? "fieldAmountKhr" : "fieldAmount"));
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit((form) => setReview(form))}
    >
      <DepositFacts deposit={deposit} />
      {type === "applied" && (
        <FormField label={t("depInvoice")}>
          {(field) => (
            <Select
              className="w-full"
              {...field}
              {...register("invoiceId", {
                onChange: (event) => {
                  const next = invoices.find(
                    (row) => row.id === event.target.value,
                  )!;
                  setValue(
                    "amount",
                    toTyped(smaller(next.dueMinor, remainingMinor), currency),
                  );
                },
              })}
            >
              {invoices.map((row) => (
                <option key={row.id} value={row.id}>
                  {t("depInvoiceOption", {
                    number: row.number,
                    due: money(row.dueMinor),
                    date: formatLedgerDate(row.dueDate),
                  })}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={`${t("depColAmount")} (${currency})`}
          error={amountError}
        >
          {(field) => (
            <Input
              required
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              {...field}
              {...register("amount", {
                validate: {
                  amount: (value) => parseTyped(value, currency) !== null,
                  limit: (value) =>
                    parseTyped(value, currency)! <= BigInt(limit),
                },
              })}
            />
          )}
        </FormField>
        <FormField
          label={t("depDate")}
          error={errors.date && t("depDateInvalid")}
        >
          {(field) => (
            <Controller
              control={control}
              name="date"
              rules={{
                validate: (value) =>
                  !!value &&
                  value >= deposit.receivedOn &&
                  value <= localDate(),
              }}
              render={({ field: { value, onChange } }) => (
                <DateSelect
                  id={field.id}
                  value={value}
                  onChange={onChange}
                  minYear={Math.max(
                    1990,
                    Number(deposit.receivedOn.slice(0, 4)) - 1,
                  )}
                  maxYear={Number(localDate().slice(0, 4))}
                />
              )}
            />
          )}
        </FormField>
        {type === "refunded" && (
          <>
            <FormField label={t("depMethod")}>
              {(field) => (
                <Select
                  className="w-full capitalize"
                  {...field}
                  {...register("method")}
                >
                  {ledgerPaymentMethods.map((method) => (
                    <option key={method} value={method}>
                      {t("ledgerMethod_" + method)}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label={t("depReferenceOptional")}>
              {(field) => (
                <Input
                  maxLength={64}
                  autoComplete="off"
                  {...field}
                  {...register("reference")}
                />
              )}
            </FormField>
          </>
        )}
      </div>
      {type === "forfeited" && (
        <FormField
          label={t("depReason")}
          error={errors.reason && t("depReasonRequired")}
        >
          {(field) => (
            <textarea
              required
              className="textarea w-full"
              rows={3}
              maxLength={500}
              {...field}
              {...register("reason", { validate: (value) => !!value.trim() })}
            />
          )}
        </FormField>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t("cancel")}</Button>
        <Button type="submit" className="btn-primary">
          {t("depReview")}
        </Button>
      </div>
    </form>
  );
}
