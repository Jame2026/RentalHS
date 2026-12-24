"use client";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  exchangeRateSchema,
  type ExchangeRateView,
} from "@/shared/schemas/exchange-rate.schema";
import { localDate } from "@/shared/utils/date";
import { formatLedgerDate } from "@/shared/utils/ledger-text";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { BackLink } from "../../properties/components/BackLink";

const riel = (rate: string) =>
  Number(rate).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "៛";

export function ExchangeRateEditor({ initial }: { initial: ExchangeRateView }) {
  const t = useTranslations();
  const locale = useLocale();
  const [view, setView] = useState(initial);
  const [rate, setRate] = useState(
    initial.current ? String(Number(initial.current.rate)) : "",
  );
  const [from, setFrom] = useState(localDate());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"fxSaved" | "fxError" | "fxBad" | null>(
    null,
  );

  async function save(event: FormEvent) {
    event.preventDefault();
    const input = exchangeRateSchema.safeParse({ rate, effectiveDate: from });
    if (!input.success) return setStatus("fxBad");
    setBusy(true);
    const response = await fetch("/api/v1/exchange-rate", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input.data),
    }).catch(() => null);
    setBusy(false);
    if (!response?.ok) return setStatus("fxError");
    setView((await response.json()) as ExchangeRateView);
    setStatus("fxSaved");
  }

  return (
    <div className="grid gap-5">
      <BackLink href={`/${locale}/settings`} label="settings" />
      <PageHeader title={t("fxTitle")} subtitle={t("fxHint")} />
      {view.sample && <Alert tone="info">{t("fxDemo")}</Alert>}
      {(status === "fxSaved" || status === "fxError") && (
        <Alert tone={status === "fxSaved" ? "success" : "error"}>
          {t(status)}
        </Alert>
      )}
      <form
        className="panel grid gap-5 p-5 xl:max-w-3xl"
        noValidate
        onSubmit={save}
      >
        <p className="khmer-safe">
          {t("fxCurrent")}:{" "}
          <b>
            {view.current ? `$1 = ${riel(view.current.rate)}` : t("fxNone")}
          </b>
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t("fxRate")}
            error={status === "fxBad" && t("fxBad")}
          >
            {(control) => (
              <Input
                {...control}
                className="w-full tabular-nums"
                inputMode="decimal"
                autoComplete="off"
                value={rate}
                disabled={view.sample}
                onChange={(event) => {
                  setRate(event.target.value);
                  setStatus(null);
                }}
              />
            )}
          </FormField>
          <FormField label={t("fxFrom")}>
            {(control) => (
              <Input
                {...control}
                type="date"
                className="w-full"
                required
                value={from}
                disabled={view.sample}
                onChange={(event) => setFrom(event.target.value)}
              />
            )}
          </FormField>
        </div>
        <p className="text-sm text-secondary-text khmer-safe">{t("fxNote")}</p>
        <button
          type="submit"
          className="btn btn-primary w-fit"
          disabled={busy || view.sample}
        >
          {t("fxSave")}
        </button>
      </form>
      {view.history.length > 0 && (
        <section className="panel p-5 xl:max-w-3xl">
          <h2 className="text-base font-semibold khmer-safe">
            {t("fxHistory")}
          </h2>
          <ul className="mt-2 divide-y divide-base-300">
            {view.history.map((row) => (
              <li
                key={row.date}
                className="flex justify-between py-2 tabular-nums"
              >
                <span>{formatLedgerDate(row.date)}</span>
                <span>{riel(row.rate)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
