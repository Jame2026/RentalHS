"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { InvoiceDetail, InvoiceLine } from "@/shared/types/invoice.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { localName, otherMinor } from "@/shared/utils/localized";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { formatUsage, periodLabel } from "../billing/utils/billing-format";
import { InvoiceBadge } from "./InvoiceBadge";
import { InvoicePaymentModal } from "./InvoicePaymentModal";

const plain = (value: string) =>
  Number(value).toLocaleString("en-US", { maximumFractionDigits: 4 });

export function InvoicePage({ invoice }: { invoice: InvoiceDetail }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  const [saved, setSaved] = useState(false);
  const { currency, exchangeRate } = invoice;
  const other = currency === "USD" ? "KHR" : "USD";
  const money = (minor: string) => formatLedgerMoney(minor, currency);
  const converted = (minor: string) => {
    const value = otherMinor(minor, currency, exchangeRate);
    return value === null ? "" : formatLedgerMoney(value, other);
  };
  const metered = (line: InvoiceLine) =>
    line.kind === "electricity" || line.kind === "water";
  const head =
    "caps bg-table-head px-4 py-3 text-xs font-semibold text-secondary-text khmer-safe";
  const cell = "border-t border-base-300 px-4 py-3 align-top";
  const sums: [string, string][] = [
    ["invcTotal", invoice.totalMinor],
    ["invcPaid", invoice.paidMinor],
    ["invcDue", invoice.dueMinor],
  ];
  return (
    <div className="grid gap-5">
      <Link
        className="link link-hover w-fit text-sm text-primary-text khmer-safe"
        href={`/${locale}/invoices`}
      >
        ← {t("invcBack")}
      </Link>
      <PageHeader
        title={invoice.number}
        subtitle={`${localName(invoice.property, invoice.propertyKm, locale)} · ${t("invcRoom")} ${invoice.room}`}
        actions={
          <>
            <a
              className="btn h-10 min-h-10 border-base-300 bg-base-100"
              download
              href={`/api/v1/invoices/${encodeURIComponent(invoice.id)}/pdf`}
            >
              {t("invcPdf")}
            </a>
            {invoice.canPay && (
              <button
                type="button"
                className="btn btn-payment h-10 min-h-10"
                onClick={() => setPaying(true)}
              >
                {t("invcPay")}
              </button>
            )}
          </>
        }
      />
      {saved && <Alert tone="success">{t("invcPaySaved")}</Alert>}
      <dl className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
        {[
          [
            t("invcTenant"),
            localName(invoice.tenant, invoice.tenantKm, locale),
          ],
          [
            t("invcPeriod"),
            invoice.period ? periodLabel(invoice.period, t) : "—",
          ],
          [t("invcIssued"), formatLedgerDate(invoice.issueDate)],
          [t("invcDueDate"), formatLedgerDate(invoice.dueDate)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-secondary-text khmer-safe">{label}</dt>
            <dd className="mt-1 font-semibold khmer-safe">{value}</dd>
          </div>
        ))}
        <div>
          <dt className="text-xs text-secondary-text khmer-safe">
            {t("invcStatus")}
          </dt>
          <dd className="mt-1">
            <InvoiceBadge state={invoice.state} />
          </dd>
        </div>
      </dl>
      <section
        className="panel relative min-w-0 overflow-x-auto"
        aria-label={t("invcDescription")}
      >
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr>
              <th scope="col" className={head + " text-left"}>
                {t("invcDescription")}
              </th>
              {(
                ["invcReadings", "invcUsage", "invcRate", "invcAmount"] as const
              ).map((key) => (
                <th key={key} scope="col" className={head + " text-right"}>
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line) => (
              <tr key={line.id}>
                <th scope="row" className={cell + " text-left khmer-safe"}>
                  {t("invcLine_" + line.kind)}
                  {["fee", "charge", "discount"].includes(line.kind) && (
                    <span className="block text-xs font-normal text-secondary-text">
                      {line.description}
                    </span>
                  )}
                </th>
                <td
                  className={
                    cell + " whitespace-nowrap text-right tabular-nums"
                  }
                >
                  {line.readings.map((row, index) => (
                    <span key={index} className="block">
                      {plain(row.previous)} → {plain(row.current)}
                    </span>
                  ))}
                </td>
                <td
                  className={
                    cell + " whitespace-nowrap text-right tabular-nums"
                  }
                >
                  {metered(line) &&
                    formatUsage(line.quantity, line.unit as "kWh", t)}
                </td>
                <td
                  className={
                    cell + " whitespace-nowrap text-right tabular-nums"
                  }
                >
                  {metered(line) &&
                    (line.sourceCurrency === "KHR"
                      ? plain(line.unitPrice) + "៛"
                      : "$" + plain(line.unitPrice))}
                </td>
                <td
                  className={
                    cell + " whitespace-nowrap text-right tabular-nums"
                  }
                >
                  <span className="block font-semibold">
                    {money(line.amountMinor)}
                  </span>
                  {line.sourceCurrency !== currency && (
                    <span className="block text-xs text-secondary-text">
                      {formatLedgerMoney(line.sourceMinor, line.sourceCurrency)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="border-t border-base-300 p-4">
          <dl className="ml-auto grid max-w-md gap-2">
            {sums.map(([key, minor]) => (
              <div
                key={key}
                className={`grid grid-cols-[1fr_auto_8rem] items-baseline gap-4 tabular-nums ${key === "invcPaid" ? "" : "font-semibold"}`}
              >
                <dt className="khmer-safe">{t(key)}</dt>
                <dd className={key === "invcTotal" ? "text-xl" : ""}>
                  {money(minor)}
                </dd>
                <dd className="text-right">{converted(minor)}</dd>
              </div>
            ))}
          </dl>
          {exchangeRate && (
            <p className="mt-3 text-right text-xs text-secondary-text khmer-safe">
              {t("invcExchange")}: $1 = {plain(exchangeRate)}៛
            </p>
          )}
        </div>
      </section>
      <section className="panel p-5">
        <h2 className="text-base font-semibold khmer-safe">
          {t("invcPayments")}
        </h2>
        {invoice.payments.length ? (
          <ul className="mt-3 divide-y divide-base-300">
            {invoice.payments.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm"
              >
                <span className="khmer-safe">
                  {formatLedgerDate(row.date)} ·{" "}
                  {t("ledgerMethod_" + row.method)}
                  {row.reference && ` · ${row.reference}`}
                  <span className="block text-xs text-secondary-text">
                    {t("invcReceipt")} {row.receipt}
                  </span>
                </span>
                <span className="text-right font-semibold tabular-nums">
                  {row.received
                    ? formatLedgerMoney(
                        row.received.minor,
                        row.received.currency,
                      )
                    : money(row.amountMinor)}
                  {row.received && (
                    <span className="block text-xs font-normal text-secondary-text">
                      = {money(row.amountMinor)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-secondary-text khmer-safe">
            {t("invcNoPayments")}
          </p>
        )}
      </section>
      {paying && (
        <InvoicePaymentModal
          invoice={invoice}
          onClose={() => setPaying(false)}
          onSaved={() => {
            setPaying(false);
            setSaved(true);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
