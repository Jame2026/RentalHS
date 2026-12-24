"use client";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import type { PaymentMethod } from "./form";
import type { LastReading } from "@/shared/types/room-assignment.types";
import { formatDay } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { assignmentErrorKey } from "./assignments.api";
import { readingProblem } from "./form";

export function ReadingField({
  label,
  value,
  onChange,
  last,
  date,
  required = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  last: LastReading;
  date: string;
  required?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const problem = readingProblem(value, last, date, required);
  // An empty field is not an error until something is typed; Confirm waits.
  const message =
    value.trim() && problem
      ? t("asnReading_" + problem, { value: last?.value ?? "" })
      : undefined;
  return (
    <FormField
      label={label}
      error={message}
      hint={
        last
          ? t("conReadingLast", {
              value: last.value,
              date: formatDay(last.date, locale),
            })
          : t("asnNoReading")
      }
    >
      {(field) => (
        <Input
          inputMode="decimal"
          autoComplete="off"
          className="tabular-nums"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...field}
        />
      )}
    </FormField>
  );
}

export function MethodField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: PaymentMethod;
  onChange: (value: PaymentMethod) => void;
}) {
  const t = useTranslations();
  return (
    <FormField label={label}>
      {(field) => (
        <Select
          className="w-full capitalize"
          value={value}
          onChange={(event) =>
            onChange(
              ledgerPaymentMethods.find(
                (method) => method === event.target.value,
              )!,
            )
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
  );
}

export type SummaryRow = [label: string, value: ReactNode];

// What will be saved, with the amount to collect or give back at the end.
export function Summary({
  rows,
  total,
  busy = false,
}: {
  rows: SummaryRow[];
  total?: SummaryRow;
  busy?: boolean;
}) {
  const t = useTranslations();
  return (
    <section
      aria-label={t("asnSummary")}
      aria-busy={busy}
      aria-live="polite"
      className={`rounded-lg bg-base-200 p-3 text-sm ${busy ? "opacity-60" : ""}`}
    >
      <h3 className="mb-1 font-semibold khmer-safe">{t("asnSummary")}</h3>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-1">
            <dt className="min-w-0 text-secondary-text khmer-safe">{label}</dt>
            <dd className="shrink-0 text-right font-semibold tabular-nums khmer-safe">
              {value}
            </dd>
          </div>
        ))}
        {total && (
          <div className="mt-1 flex justify-between gap-3 border-t border-base-300 pt-2 text-base font-semibold">
            <dt className="khmer-safe">{total[0]}</dt>
            <dd className="shrink-0 tabular-nums">{total[1]}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

export function FormFooter({
  error,
  disabled,
  pending,
  onCancel,
}: {
  error: Error | null;
  disabled: boolean;
  pending: boolean;
  onCancel: () => void;
}) {
  const t = useTranslations();
  return (
    <>
      {error && <Alert>{t(assignmentErrorKey(error))}</Alert>}
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={pending} onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          className="btn-primary"
          disabled={disabled || pending}
        >
          {pending && (
            <span
              aria-hidden="true"
              className="loading loading-spinner loading-sm"
            />
          )}
          {t("asnConfirm")}
        </Button>
      </div>
    </>
  );
}
