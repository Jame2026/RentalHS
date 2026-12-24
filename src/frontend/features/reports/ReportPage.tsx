import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { reportGroups } from "@/shared/constants/reports";
import type { ReportColumn, ReportView } from "@/shared/types/report.types";
import {
  formatReportCell,
  formatReportValue,
  reportPeriod,
  textOf,
} from "@/shared/utils/report-text";
import { Breadcrumb } from "@/frontend/components/layouts/Breadcrumb";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import {
  ArrowDownTrayIcon,
  ChevronDownIcon,
  PrinterIcon,
} from "@/frontend/lib/icons";
import { ReportChart } from "./ReportChart";
import { ReportFilters } from "./ReportFilters";

const isNumber = ({ type }: ReportColumn) =>
  type === "number" || type === "percent" || type === "money";

function Amount({ main, khr }: { main: string; khr?: string }) {
  return (
    <>
      {main}
      {khr && (
        <span className="block text-xs font-normal text-secondary-text">
          {khr}
        </span>
      )}
    </>
  );
}

// The page of every report. Filters, order and page are all in its address.
export function ReportPage({ view }: { view: ReportView }) {
  const t = useTranslations();
  const locale = useLocale();
  const { report, filters, columns, rows, totals, cards, chart } = view;
  const { sort, dir, page, limit, total } = view;
  const pages = Math.max(1, Math.ceil(total / limit));
  const group = reportGroups.find(({ key }) => key === report.group);
  const query = (extra: Record<string, string>) =>
    "?" + new URLSearchParams({ ...filters, sort, dir, ...extra });
  const path = `/${locale}${report.route}`;
  const icon = { "aria-hidden": true, className: "size-4" } as const;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <Breadcrumb
          items={[
            { label: t("reports"), href: `/${locale}/reports` },
            { label: group ? textOf(group.title, locale) : "" },
          ]}
        />
        <PageHeader
          title={textOf(report.title, locale)}
          subtitle={
            <span className="khmer-safe">{reportPeriod(view, locale, t)}</span>
          }
          actions={
            <>
              <a
                className="btn border-base-300 bg-base-100"
                href={`${path}/print${query({})}`}
                target="_blank"
                rel="noopener"
              >
                <PrinterIcon {...icon} />
                {t("repPrint")}
              </a>
              <a
                className="btn border-base-300 bg-base-100"
                href={`/api/v1/reports/${report.key}/csv${query({ locale })}`}
                download
              >
                <ArrowDownTrayIcon {...icon} />
                {t("repCsv")}
              </a>
            </>
          }
        />
      </div>
      <ReportFilters view={view} />
      {cards.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label.en} className="panel p-4">
              <dt className="text-sm text-secondary-text khmer-safe">
                {textOf(card.label, locale)}
              </dt>
              <dd className="mt-1 text-xl font-semibold break-words tabular-nums">
                <Amount
                  {...formatReportValue(
                    card.type,
                    card.value,
                    card.khr,
                    locale,
                  )}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {chart && chart.points.length > 0 && (
        <ReportChart
          title={textOf(chart.title, locale)}
          type={chart.type}
          points={chart.points}
        />
      )}
      <section className="panel overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  {columns.map((column) => {
                    const active = column.key === sort;
                    const next = active && dir === "asc" ? "desc" : "asc";
                    const order = dir === "asc" ? "ascending" : "descending";
                    return (
                      <th
                        key={column.key}
                        scope="col"
                        aria-sort={active ? order : undefined}
                        className={isNumber(column) ? "text-right" : undefined}
                      >
                        <Link
                          className="inline-flex items-center gap-1 hover:underline khmer-safe"
                          href={path + query({ sort: column.key, dir: next })}
                          scroll={false}
                        >
                          {textOf(column.label, locale)}
                          {active && (
                            <ChevronDownIcon
                              aria-hidden="true"
                              className={`size-3 ${dir === "asc" ? "rotate-180" : ""}`}
                            />
                          )}
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={
                          isNumber(column)
                            ? "text-right whitespace-nowrap tabular-nums"
                            : "khmer-safe whitespace-nowrap"
                        }
                      >
                        <Amount {...formatReportCell(row, column, locale)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-base-200 text-sm font-semibold text-base-content">
                  {columns.map((column, index) => (
                    <td
                      key={column.key}
                      className={
                        isNumber(column)
                          ? "text-right whitespace-nowrap tabular-nums"
                          : "khmer-safe whitespace-nowrap"
                      }
                    >
                      {totals[column.key] === undefined ? (
                        !index && t("repTotal", { count: String(total) })
                      ) : (
                        <Amount {...formatReportCell(totals, column, locale)} />
                      )}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <EmptyState>{t("repEmpty")}</EmptyState>
        )}
      </section>
      {pages > 1 && (
        <nav
          aria-label={t("repPages")}
          className="flex items-center justify-center gap-3 text-sm"
        >
          {page > 1 && (
            <Link
              className="btn btn-sm h-9 border-base-300 bg-base-100"
              href={path + query({ page: String(page - 1) })}
            >
              {t("repPrevious")}
            </Link>
          )}
          <span className="khmer-safe">
            {t("repPageOf", { page: String(page), pages: String(pages) })}
          </span>
          {page < pages && (
            <Link
              className="btn btn-sm h-9 border-base-300 bg-base-100"
              href={path + query({ page: String(page + 1) })}
            >
              {t("repNext")}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
