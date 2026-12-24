import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { reportGroups } from "@/shared/constants/reports";
import type {
  ReportColumn,
  ReportRow,
  ReportTone,
  ReportView,
} from "@/shared/types/report.types";
import {
  formatReportCell,
  formatReportValue,
  reportSubtitle,
  textOf,
} from "@/shared/utils/report-text";
import { Breadcrumb } from "@/frontend/components/layouts/Breadcrumb";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Badge } from "@/frontend/components/ui/Badge";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import {
  ArrowDownTrayIcon,
  ChevronDownIcon,
  PrinterIcon,
} from "@/frontend/lib/icons";
import { ReportChart } from "./ReportChart";
import { ReportFilters } from "./ReportFilters";
import { ReportStackedChart } from "./ReportStackedChart";

const tones: Record<ReportTone, string> = {
  success: "text-success-text",
  warning: "text-warning-text",
  error: "text-error-text",
  info: "text-primary-text",
  occupied: "text-info-text",
  neutral: "text-secondary-text",
};

const isNumber = ({ type }: ReportColumn) =>
  type === "number" || type === "percent" || type === "money";

const cellClass = (column: ReportColumn) =>
  `${isNumber(column) ? "text-right tabular-nums" : "khmer-safe"} whitespace-nowrap ${column.strong ? "font-semibold!" : ""}`;

function Amount({ main, khr, days }: ReturnType<typeof formatReportCell>) {
  return (
    <>
      {main}
      {khr && (
        <span className="block text-xs font-normal text-secondary-text">
          {khr}
        </span>
      )}
      {days && (
        <span className={`block text-xs font-semibold ${tones[days.tone]}`}>
          {days.text}
        </span>
      )}
    </>
  );
}

function Cell({ row, column }: { row: ReportRow; column: ReportColumn }) {
  const locale = useLocale();
  const content = <Amount {...formatReportCell(row, column, locale)} />;
  if (column.badge) {
    const choice = column.choices?.find(
      ({ value }) => value === row[column.key],
    );
    return <Badge tone={choice?.tone ?? "neutral"}>{content}</Badge>;
  }
  const href = column.hrefKey && row[column.hrefKey];
  if (!href) return content;
  return (
    <Link
      className="text-primary-text hover:underline"
      href={`/${locale}${href}`}
      prefetch={false}
    >
      {content}
    </Link>
  );
}

// The page of every report. Filters, order and page are all in its address.
export function ReportPage({ view }: { view: ReportView }) {
  const t = useTranslations();
  const locale = useLocale();
  const { report, filters, columns, rows, totals, cards, chart } = view;
  const { siblings, notes, totalCount } = view;
  const { propertyId } = filters;
  const hasTotals = Object.keys(totals).length > 0;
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
            <span className="khmer-safe">
              {reportSubtitle(view, locale, t)}
            </span>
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
      {siblings.length > 1 && (
        <nav aria-label={t("repTabs")} className="flex flex-wrap gap-2">
          {siblings.map(({ key, title, route }) => (
            <Link
              key={key}
              href={
                `/${locale}${route}` +
                (propertyId ? "?" + new URLSearchParams({ propertyId }) : "")
              }
              aria-current={key === report.key ? "page" : undefined}
              className={`btn h-auto min-h-10 khmer-safe ${
                key === report.key
                  ? "border-primary bg-tint-primary text-primary-text"
                  : "border-base-300 bg-base-100"
              }`}
            >
              {textOf(title, locale)}
            </Link>
          ))}
        </nav>
      )}
      <ReportFilters view={view} />
      {cards.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label.en} className="panel p-4">
              <dt className="text-sm text-secondary-text khmer-safe">
                {textOf(card.label, locale)}
              </dt>
              <dd
                className={`mt-1 text-xl font-semibold break-words tabular-nums ${
                  card.tone && card.value !== "0" ? tones[card.tone] : ""
                }`}
              >
                <Amount
                  {...formatReportValue(
                    card.type,
                    card.value,
                    card.khr,
                    locale,
                  )}
                />
                {card.suffix && card.value !== null && (
                  <> {textOf(card.suffix, locale)}</>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {chart?.kind === "stacked" && chart.rows.length > 0 && (
        <ReportStackedChart chart={chart} />
      )}
      {chart?.kind === "bars" && chart.points.length > 0 && (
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
                        {column.fixed ? (
                          textOf(column.label, locale)
                        ) : (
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
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((column) => (
                      <td key={column.key} className={cellClass(column)}>
                        <Cell row={row} column={column} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {hasTotals && (
                <tfoot>
                  <tr className="bg-base-200 text-sm font-semibold text-base-content">
                    {columns.map((column, index) => (
                      <td
                        key={column.key}
                        className={`${cellClass(column)} font-semibold!`}
                      >
                        {totals[column.key] !== undefined ? (
                          <Amount
                            {...formatReportCell(totals, column, locale)}
                          />
                        ) : index === 0 ? (
                          t("repTotalLabel")
                        ) : (
                          index === 1 &&
                          totalCount &&
                          textOf(totalCount, locale)
                        )}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <>
            <EmptyState>
              {report.empty ? textOf(report.empty, locale) : t("repEmpty")}
            </EmptyState>
            <div className="flex justify-center gap-2 pb-6 empty:hidden">
              {report.key === "room-occupancy" && view.canAddProperty && (
                <Link
                  className="btn btn-primary"
                  href={`/${locale}/settings/properties?new=1`}
                >
                  {t("repAddProperty")}
                </Link>
              )}
              {report.filters.length > 1 && (
                <Link className="btn border-base-300 bg-base-100" href={path}>
                  {t("repClear")}
                </Link>
              )}
            </div>
          </>
        )}
      </section>
      {(report.note || notes.length > 0) && (
        <div className="grid gap-1 text-sm text-secondary-text khmer-safe">
          {[...(report.note ? [report.note] : []), ...notes].map((note) => (
            <p key={note.en}>{textOf(note, locale)}</p>
          ))}
        </div>
      )}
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
