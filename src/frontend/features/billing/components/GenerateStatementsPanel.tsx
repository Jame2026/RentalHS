"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { BoltIcon } from "@/frontend/lib/icons";
import type { BillableContract } from "@/shared/types/billing.types";
import { addMoney, formatByCurrency, toMoney } from "../utils/billing-format";

export type DeliveryOptions = {
  email: boolean;
  telegram: boolean;
  pdf: boolean;
};

export function generateLabel(
  count: number,
  t: (key: string, values?: Record<string, number>) => string,
) {
  if (!count) return t("billingGenerateNone");
  return count === 1
    ? t("billingGenerateOne")
    : t("billingGenerateMany", { count });
}

function Row({ label, value }: { label: string; value: string | string[] }) {
  const values = Array.isArray(value) ? value : [value];
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <dt className="text-secondary-text khmer-safe">{label}</dt>
      <dd className="text-right font-medium tabular-nums">
        {values.map((item) => (
          <span key={item} className="block">
            {item}
          </span>
        ))}
      </dd>
    </div>
  );
}

export function GenerateStatementsPanel({
  period,
  periodLabel,
  contracts,
  selected,
  canGenerate,
  busy,
  options,
  onOptions,
  onGenerate,
}: {
  period: string;
  periodLabel: string;
  contracts: BillableContract[];
  selected: ReadonlySet<string>;
  canGenerate: boolean;
  busy: boolean;
  options: DeliveryOptions;
  onOptions: (options: DeliveryOptions) => void;
  onGenerate: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const chosen = contracts.filter((row) => selected.has(row.id));
  const sums = { rent: {}, utilities: {}, charges: {}, total: {} } as Record<
    "rent" | "utilities" | "charges" | "total",
    Parameters<typeof addMoney>[0]
  >;
  for (const row of chosen) {
    addMoney(
      sums.rent,
      row.currency,
      BigInt(row.rentMinor) + BigInt(row.feesMinor),
    );
    addMoney(
      sums.utilities,
      row.currency,
      BigInt(row.electricity?.amountMinor ?? 0) +
        BigInt(row.water?.amountMinor ?? 0),
    );
    addMoney(
      sums.charges,
      row.currency,
      BigInt(row.chargesMinor) - BigInt(row.discountsMinor),
    );
    addMoney(sums.total, row.currency, row.totalMinor);
  }
  const count = (status: BillableContract["status"]) =>
    contracts.filter((row) => row.status === status).length;
  const money = (key: keyof typeof sums) =>
    formatByCurrency(toMoney(sums[key]));
  return (
    <section className="panel grid gap-4 p-5" aria-labelledby="generate-title">
      <h2 id="generate-title" className="text-base font-semibold khmer-safe">
        {t("billingGenerateTitle")}
      </h2>
      <p className="text-sm leading-relaxed text-secondary-text khmer-safe">
        {t.rich("billingGenerateDescription", {
          period: periodLabel,
          b: (chunks) => (
            <strong className="text-base-content">{chunks}</strong>
          ),
          link: (chunks) => (
            <Link
              className="link link-primary"
              href={`/${locale}/meter-readings?period=${period}`}
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
      <dl className="divide-y divide-base-300 border-y border-base-300 text-sm">
        <Row
          label={t("billingSummarySelected")}
          value={String(chosen.length)}
        />
        <Row
          label={t("billingSummaryEligible")}
          value={String(count("unbilled"))}
        />
        <Row
          label={t("billingSummaryBilled")}
          value={String(count("billed"))}
        />
        <Row
          label={t("billingSummaryMissing")}
          value={String(count("missingReadings"))}
        />
        <Row label={t("billingSummaryRent")} value={money("rent")} />
        <Row label={t("billingSummaryUtilities")} value={money("utilities")} />
        <Row label={t("billingSummaryCharges")} value={money("charges")} />
        <Row label={t("billingSummaryTotal")} value={money("total")} />
      </dl>
      <fieldset className="grid gap-2 text-sm">
        <legend className="sr-only">{t("billingDelivery")}</legend>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="checkbox checkbox-sm rounded-[4px] mt-0.5"
            disabled
            checked={false}
            readOnly
          />
          <span className="khmer-safe">
            {t("billingNotifyEmail")}
            <span className="block text-xs text-secondary-text">
              {t("billingNotifyUnavailable")}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="checkbox checkbox-sm rounded-[4px] mt-0.5"
            disabled
            checked={false}
            readOnly
          />
          <span className="khmer-safe">
            {t("billingNotifyTelegram")}
            <span className="block text-xs text-secondary-text">
              {t("billingNotifyUnavailable")}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="checkbox checkbox-sm rounded-[4px] checkbox-primary mt-0.5"
            checked={options.pdf}
            onChange={(event) =>
              onOptions({ ...options, pdf: event.target.checked })
            }
          />
          <span className="khmer-safe">{t("billingNotifyPdf")}</span>
        </label>
      </fieldset>
      {canGenerate ? (
        <button
          type="button"
          className="btn btn-primary h-11 min-h-11 w-full rounded-lg font-semibold"
          disabled={!chosen.length || busy}
          aria-busy={busy}
          onClick={onGenerate}
        >
          {busy ? (
            <span
              className="loading loading-spinner loading-sm"
              aria-hidden="true"
            />
          ) : (
            <BoltIcon aria-hidden="true" className="size-5" />
          )}
          {busy ? t("billingGenerating") : generateLabel(chosen.length, t)}
        </button>
      ) : (
        <p className="text-sm text-secondary-text khmer-safe">
          {t("billingNoPermission")}
        </p>
      )}
    </section>
  );
}
