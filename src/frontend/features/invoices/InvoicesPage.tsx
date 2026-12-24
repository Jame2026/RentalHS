import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  invoiceStates,
  type InvoiceQuery,
} from "@/shared/schemas/invoice-payment.schema";
import type { InvoiceList } from "@/shared/types/invoice.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { localName, otherMinor } from "@/shared/utils/localized";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { periodLabel } from "../billing/utils/billing-format";
import { InvoiceBadge } from "./InvoiceBadge";

export function InvoicesPage({
  list,
  query,
}: {
  list: InvoiceList;
  query: InvoiceQuery;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const head =
    "caps bg-table-head px-4 py-3 text-xs font-semibold text-secondary-text khmer-safe";
  const cell = "border-t border-base-300 px-4 py-3";
  return (
    <div className="grid gap-5">
      <PageHeader title={t("invoices")} subtitle={t("invcSubtitle")} />
      {list.sample && <Alert tone="info">{t("invcDemo")}</Alert>}
      <form
        className="panel flex flex-wrap items-center gap-3 p-4"
        role="search"
      >
        <Input
          type="search"
          name="q"
          maxLength={80}
          className="w-full sm:w-80"
          defaultValue={query.q ?? query.number}
          aria-label={t("invcSearch")}
          placeholder={t("invcSearch")}
        />
        <Input
          type="month"
          name="period"
          className="w-full sm:w-44"
          defaultValue={query.period}
          aria-label={t("invcPeriod")}
        />
        <Select
          name="status"
          className="w-full sm:w-44"
          defaultValue={query.status ?? ""}
          aria-label={t("invcStatus")}
        >
          <option value="">{t("invcAllStatuses")}</option>
          {invoiceStates.map((state) => (
            <option key={state} value={state}>
              {t("invcState_" + state)}
            </option>
          ))}
        </Select>
        {query.propertyId && (
          <input type="hidden" name="propertyId" value={query.propertyId} />
        )}
        <button type="submit" className="btn border-base-300 bg-base-100">
          {t("invcFilter")}
        </button>
      </form>
      <section
        className="panel relative min-w-0 overflow-x-auto"
        aria-label={t("invoices")}
      >
        {list.rows.length ? (
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr>
                {(
                  [
                    "invcNumber",
                    "invcTenant",
                    "invcRoom",
                    "invcPeriod",
                    "invcDueDate",
                  ] as const
                ).map((key) => (
                  <th key={key} scope="col" className={head + " text-left"}>
                    {t(key)}
                  </th>
                ))}
                <th scope="col" className={head + " text-right"}>
                  {t("invcTotal")}
                </th>
                <th scope="col" className={head + " text-left"}>
                  {t("invcStatus")}
                </th>
                <th scope="col" className={head}>
                  <span className="sr-only">{t("invcPdf")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => {
                const other = otherMinor(
                  row.totalMinor,
                  row.currency,
                  row.exchangeRate,
                );
                return (
                  <tr key={row.id} className="hover:bg-base-200">
                    <td className={cell}>
                      <Link
                        className="whitespace-nowrap font-medium text-primary-text hover:underline"
                        href={`/${locale}/invoices/${encodeURIComponent(row.id)}`}
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className={cell + " khmer-safe"}>
                      {localName(row.tenant, row.tenantKm, locale)}
                    </td>
                    <td className={cell}>
                      {row.room}
                      <span className="block text-xs text-secondary-text khmer-safe">
                        {row.property}
                      </span>
                    </td>
                    <td className={cell + " khmer-safe"}>
                      {row.period ? periodLabel(row.period, t) : "—"}
                    </td>
                    <td className={cell + " tabular-nums"}>
                      {formatLedgerDate(row.dueDate)}
                    </td>
                    <td className={cell + " text-right tabular-nums"}>
                      <span className="block font-semibold">
                        {formatLedgerMoney(row.totalMinor, row.currency)}
                      </span>
                      {other !== null && (
                        <span className="block text-xs text-secondary-text">
                          {formatLedgerMoney(
                            other,
                            row.currency === "USD" ? "KHR" : "USD",
                          )}
                        </span>
                      )}
                    </td>
                    <td className={cell}>
                      <InvoiceBadge state={row.state} />
                    </td>
                    <td className={cell + " text-right"}>
                      <a
                        className="btn btn-sm border-base-300 bg-base-100"
                        download
                        href={`/api/v1/invoices/${encodeURIComponent(row.id)}/pdf`}
                      >
                        PDF<span className="sr-only"> {row.number}</span>
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-6">
            <EmptyState>{t("invcNone")}</EmptyState>
          </div>
        )}
      </section>
    </div>
  );
}
