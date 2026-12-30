"use client";
import { useTranslations } from "next-intl";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import type { Currency } from "@/shared/types/currency.types";
import type { OutstandingInvoice } from "@/shared/types/tenant-ledger.types";
import { localDate } from "@/shared/utils/date";
import {
  payOldest,
  settlementModes,
  type DepositSplit,
} from "@/shared/utils/deposit-split";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { Facts, type Fact } from "./ContractCard";
import type { SettlementForm, SettlementProblem } from "./settlement";

const parts = [
  ["applied", "conSplitApplied"],
  ["refunded", "conSplitRefunded"],
  ["forfeited", "conSplitForfeited"],
] as const;

// How a held deposit is settled. Shared by the contract page and checkout.
export function SettlementFields({
  form,
  onChange,
  split,
  problem,
  held,
  owed,
  currency,
  receivedOn,
}: {
  form: SettlementForm;
  onChange: (form: SettlementForm) => void;
  split: DepositSplit;
  // Shown once the user has tried to continue.
  problem: SettlementProblem;
  held: bigint;
  owed: bigint;
  currency: Currency;
  receivedOn: string;
}) {
  const t = useTranslations();
  const set = (change: Partial<SettlementForm>) =>
    onChange({ ...form, ...change });
  const money = (amount: bigint) => formatLedgerMoney(amount, currency);
  const custom = form.mode === "split";
  return (
    <div className="grid gap-4">
      <FormField label={t("conSettlement")}>
        {(field) => (
          <Select
            className="w-full"
            value={form.mode}
            onChange={(event) =>
              set({ mode: event.target.value as SettlementForm["mode"] })
            }
            {...field}
          >
            {settlementModes.map((mode) => (
              <option key={mode} value={mode}>
                {t("conMode_" + mode)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      {custom &&
        parts.map(([name, label]) => (
          <FormField key={name} label={`${t(label)} (${currency})`}>
            {(field) => (
              <Input
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums"
                value={form[name]}
                onChange={(event) => set({ [name]: event.target.value })}
                {...field}
              />
            )}
          </FormField>
        ))}
      {problem === "split" && (
        <p role="alert" className="text-sm text-error-text khmer-safe">
          {t("conSplitError", { held: money(held) })}
        </p>
      )}
      {problem === "owed" && (
        <p role="alert" className="text-sm text-error-text khmer-safe">
          {t("conSplitOwed", { owed: money(owed) })}
        </p>
      )}
      {(split.refunded > 0n || custom) && (
        <>
          <FormField label={t("conRefundMethod")}>
            {(field) => (
              <Select
                className="w-full capitalize"
                value={form.method}
                onChange={(event) =>
                  set({
                    method: event.target.value as SettlementForm["method"],
                  })
                }
                {...field}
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
                value={form.reference}
                onChange={(event) => set({ reference: event.target.value })}
                {...field}
              />
            )}
          </FormField>
        </>
      )}
      <FormField
        label={t("conSettleDate")}
        error={problem === "date" && t("depDateInvalid")}
      >
        {(field) => (
          <DateSelect
            id={field.id}
            value={form.date}
            onChange={(value) => set({ date: value })}
            minYear={Math.max(1990, Number(receivedOn.slice(0, 4)) - 1)}
            maxYear={Number(localDate().slice(0, 4))}
          />
        )}
      </FormField>
      {(split.forfeited > 0n || custom) && (
        <FormField
          label={t("conReason")}
          error={problem === "reason" && t("conReasonRequired")}
        >
          {(field) => (
            <textarea
              className="textarea w-full"
              rows={2}
              maxLength={500}
              value={form.reason}
              onChange={(event) => set({ reason: event.target.value })}
              {...field}
            />
          )}
        </FormField>
      )}
    </div>
  );
}

// What each part of the settlement does, invoice by invoice.
export function SettlementPreview({
  split,
  invoices,
  owed,
  currency,
}: {
  split: DepositSplit;
  invoices: OutstandingInvoice[];
  owed: bigint;
  currency: Currency;
}) {
  const t = useTranslations();
  const money = (amount: bigint) => formatLedgerMoney(amount, currency);
  const rows: Fact[] = payOldest(split.applied, invoices).map(
    ({ invoice, amount }) => [
      t("conPays", { number: invoice.number }),
      money(amount),
    ],
  );
  if (split.refunded) rows.push([t("conRefunded"), money(split.refunded)]);
  if (split.forfeited) rows.push([t("conForfeited"), money(split.forfeited)]);
  rows.push([t("conDebtLeft"), money(owed - split.applied)]);
  return (
    <div className="rounded-lg bg-base-200 p-3">
      <h3 className="text-sm font-semibold khmer-safe">{t("conPreview")}</h3>
      <Facts rows={rows} />
    </div>
  );
}
