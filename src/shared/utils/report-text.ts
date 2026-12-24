import type { Locale } from "../constants/locales.ts";
import type { Currency } from "../types/currency.types.ts";
import type {
  ReportColumn,
  ReportColumnType,
  ReportRow,
  ReportTone,
  ReportView,
  Text,
} from "../types/report.types.ts";
import { formatDay, formatMonthName } from "./date.ts";
import { formatLedgerMoney } from "./ledger-text.ts";
import { localName } from "./localized.ts";

export const textOf = (text: Text, locale: string) =>
  locale === "km" ? text.km : text.en;

const grouped = (value: string) => {
  const [whole, fraction] = value.split(".");
  return (
    BigInt(whole).toLocaleString("en-US") + (fraction ? "." + fraction : "")
  );
};

// A value as people read it, with riel below dollars.
export function formatReportValue(
  type: ReportColumnType,
  value: string | null,
  khr: string | null,
  locale: string,
): { main: string; khr?: string } {
  if (value === null || value === "") return { main: "—" };
  switch (type) {
    case "money":
      return {
        main: formatLedgerMoney(value, "USD"),
        khr: khr === null ? undefined : formatLedgerMoney(khr, "KHR"),
      };
    case "date":
      return { main: formatDay(value, locale) };
    case "number":
      return { main: grouped(value) };
    case "percent":
      return { main: grouped(value) + "%" };
    default:
      return { main: value };
  }
}

const count = (value: number, unit: "month" | "day", locale: string) =>
  locale === "km"
    ? `${value} ${unit === "month" ? "ខែ" : "ថ្ងៃ"}`
    : `${value} ${unit}${value === 1 ? "" : "s"}`;

// What happened, in words: how long a contract or a stay is, or the change of
// rent. Null when it is not known.
export function reportDetail(row: ReportRow, locale: string): string | null {
  const km = locale === "km";
  const months = Number(row.months ?? 0);
  const length = months || Number(row.days ?? 0);
  const unit = months ? "month" : "day";
  const money = (minor: string | null, currency: string | null) =>
    formatLedgerMoney(minor ?? "0", currency as Currency);
  switch (row.detail) {
    case "term":
      return km
        ? "កិច្ចសន្យា " + count(length, unit, locale)
        : `${length}-${unit} contract`;
    case "open":
      return km ? "កិច្ចសន្យាគ្មានថ្ងៃបញ្ចប់" : "Contract without an end date";
    case "stay":
      return (km ? "ស្នាក់នៅ " : "Stayed ") + count(length, unit, locale);
    case "rent":
      return `${km ? "ថ្លៃជួល" : "Rent"} ${money(row.oldRent, row.oldCurrency)} → ${money(row.newRent, row.newCurrency)}`;
    default:
      return null;
  }
}

// Days empty: orange after a month, red after three.
export const daysTone = (days: number): ReportTone =>
  days > 90 ? "error" : days > 30 ? "warning" : "neutral";

// The text of a cell: a Khmer name or a readable status where there is one.
export function reportCellText(
  row: ReportRow,
  { key, kmKey, choices, type, none, fromKey }: ReportColumn,
  locale: string,
) {
  if (type === "detail") return reportDetail(row, locale);
  const value = row[key] ?? null;
  if (value === null) return none ? textOf(none, locale) : null;
  if (fromKey && row[fromKey]) return `${row[fromKey]} → ${value}`;
  const named = choices?.find((choice) => choice.value === value);
  if (named) return textOf(named.label, locale);
  return kmKey ? localName(value, row[kmKey], locale) : value;
}

export const formatReportCell = (
  row: ReportRow,
  column: ReportColumn,
  locale: string,
): {
  main: string;
  khr?: string;
  days?: { text: string; tone: ReportTone };
} => {
  const days = column.daysKey ? row[column.daysKey] : null;
  return {
    ...formatReportValue(
      column.type,
      reportCellText(row, column, locale),
      column.khr ? (row[column.key + "Khr"] ?? null) : null,
      locale,
    ),
    ...(days
      ? {
          days: {
            text: count(Number(days), "day", locale),
            tone: daysTone(Number(days)),
          },
        }
      : {}),
  };
};

// "2026-11" as "Nov 2026". Any other label stays as it is.
export const formatReportLabel = (label: string, locale: string) =>
  /^\d{4}-\d{2}$/.test(label)
    ? `${formatMonthName(label + "-01", locale)} ${label.slice(0, 4)}`
    : label;

type Translate = (key: string, values?: Record<string, string>) => string;

// "Dec 1, 2026 – Dec 24, 2026", or the day the figures are from.
export function reportPeriod(
  { filters, today }: Pick<ReportView, "filters" | "today">,
  locale: Locale | string,
  t: Translate,
) {
  const { from, to, month, fromMonth, toMonth } = filters;
  const date = (value: string) => formatDay(value, locale);
  if (from && to) return `${date(from)} – ${date(to)}`;
  if (from) return t("repFromDate", { date: date(from) });
  if (to) return t("repToDate", { date: date(to) });
  if (month) return formatReportLabel(month, locale);
  if (fromMonth)
    return `${formatReportLabel(fromMonth, locale)} – ${formatReportLabel(toMonth, locale)}`;
  return t("repAsOf", { date: date(today) });
}

const propertyName = ({ filters, options }: ReportView, locale: string) => {
  const found = options.properties.find(({ id }) => id === filters.propertyId);
  return found && localName(found.name, found.nameKm, locale);
};

// The line below the title.
export function reportSubtitle(view: ReportView, locale: string, t: Translate) {
  const { report, today } = view;
  if (report.subtitle)
    return textOf(report.subtitle, locale).replace(
      "{date}",
      formatDay(today, locale),
    );
  const period = reportPeriod(view, locale, t);
  if (!report.filters.some(({ kind }) => kind === "dates")) return period;
  const property = propertyName(view, locale) ?? t("repAll_property");
  return `${property} · ${period}`;
}

// The name of "no choice" in a list of choices.
export const reportAllKey = (kind: string) =>
  kind === "property" || kind === "action" ? "repAll_" + kind : "repAll";

// The chosen filters by name, for the printed page. Dates are in the period.
export function reportFilterText(
  { report, filters, options }: ReportView,
  locale: string,
  t: Translate,
) {
  return report.filters.flatMap((filter): [string, string][] => {
    if (filter.kind === "property" || filter.kind === "tenant") {
      const label = t("repFilter_" + filter.kind);
      const tenant = filter.kind === "tenant";
      const id = tenant ? filters.tenantId : filters.propertyId;
      const found = (tenant ? options.tenants : options.properties).find(
        (option) => option.id === id,
      );
      return [
        [
          label,
          found
            ? localName(found.name, found.nameKm, locale)
            : t(reportAllKey(filter.kind)),
        ],
      ];
    }
    if (!("choices" in filter)) return [];
    const label = t("repFilter_" + filter.kind);
    const found = filter.choices.find(
      ({ value }) => value === filters[filter.kind],
    );
    return [
      [
        label,
        found ? textOf(found.label, locale) : t(reportAllKey(filter.kind)),
      ],
    ];
  });
}
