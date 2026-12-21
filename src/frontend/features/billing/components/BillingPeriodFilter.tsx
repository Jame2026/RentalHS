"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { billingPeriodSchema } from "@/shared/schemas/billing.schema";
import { CalendarDaysIcon } from "@/frontend/lib/icons";
import type { BillingProperty } from "../types/billing.types";

const months = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);

export function BillingPeriodFilter({
  period,
  propertyId,
  properties,
  currentYear,
  loading,
  onLoad,
}: {
  period: string;
  propertyId: string;
  properties: BillingProperty[];
  currentYear: number;
  loading: boolean;
  onLoad: (period: string, propertyId: string) => void;
}) {
  const t = useTranslations();
  const [year, setYear] = useState(period.slice(0, 4));
  const [month, setMonth] = useState(period.slice(5, 7));
  const [property, setProperty] = useState(propertyId);
  const [invalid, setInvalid] = useState(false);
  const years = Array.from({ length: 7 }, (_, i) =>
    String(currentYear - 5 + i),
  );
  if (!years.includes(year)) years.unshift(year);
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = `${year}-${month}`;
    const valid = billingPeriodSchema.safeParse(next).success;
    setInvalid(!valid);
    if (valid) onLoad(next, property);
  }
  const field = "select select-bordered h-10 min-h-10 rounded-lg";
  return (
    <form
      onSubmit={submit}
      className="panel flex min-h-[100px] flex-wrap items-end gap-4 p-5"
      aria-describedby={invalid ? "billing-period-error" : undefined}
    >
      <fieldset className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-1.5">
        <legend className="mb-1.5 text-sm font-medium khmer-safe">
          {t("billingPeriod")}
        </legend>
        <div className="flex items-center gap-2">
          <CalendarDaysIcon
            aria-hidden="true"
            className="size-5 shrink-0 text-secondary-text"
          />
          <select
            aria-label={t("billingMonth")}
            className={field + " w-40 min-w-0 shrink"}
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          >
            {months.map((value) => (
              <option key={value} value={value}>
                {t("billingMonth" + value)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("billingYear")}
            className={field + " w-28 min-w-0 shrink"}
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            {years.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
      </fieldset>
      {properties.length > 1 && (
        <label className="grid gap-1.5">
          <span className="text-sm font-medium khmer-safe">
            {t("billingProperty")}
          </span>
          <select
            className={field + " w-56 max-w-full"}
            value={property}
            onChange={(event) => setProperty(event.target.value)}
          >
            <option value="">{t("billingAllProperties")}</option>
            {properties.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="submit"
        className="btn h-10 min-h-10 rounded-lg border-base-300 bg-base-100 px-5 font-semibold max-sm:w-full"
        disabled={loading}
      >
        {loading && <span className="loading loading-spinner loading-xs" />}
        {t("billingLoad")}
      </button>
      {invalid && (
        <p
          id="billing-period-error"
          role="alert"
          className="w-full text-sm text-error-text"
        >
          {t("billingInvalidPeriod")}
        </p>
      )}
    </form>
  );
}
