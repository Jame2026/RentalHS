import type { Locale } from "@/shared/constants/locales";
import type { ReportColumn, ReportView } from "@/shared/types/report.types";
import { formatDateTime } from "@/shared/utils/date";
import {
  formatReportCell,
  formatReportValue,
  reportCellText,
  reportFilterText,
  reportPeriod,
  textOf,
} from "@/shared/utils/report-text";
import { getTranslations } from "../../lib/translations";
import {
  csvField,
  decimalString,
  safeCell,
} from "../tenant-ledger/tenant-ledger.calculator";
import { escapeHtml, fontCss } from "../tenant-ledger/tenant-ledger.export";

export const reportFileName = ({ report, today }: ReportView) =>
  `${report.key}-${today}.csv`;

export function reportCsv(
  { columns, rows }: Pick<ReportView, "columns" | "rows">,
  locale: Locale,
) {
  const header = columns.flatMap(({ label, type, khr, daysKey }) => {
    const text = textOf(label, locale);
    if (type === "money")
      return [`${text} (USD)`, ...(khr ? [`${text} (KHR)`] : [])];
    const days = locale === "km" ? "ចំនួនថ្ងៃ" : "days";
    return daysKey ? [text, `${text} (${days})`] : [text];
  });
  const lines = rows.map((row) =>
    columns.flatMap((column) => {
      const value = reportCellText(row, column, locale) ?? "";
      if (column.type === "money")
        return [
          value && decimalString(BigInt(value), "USD"),
          ...(column.khr ? [row[column.key + "Khr"] ?? ""] : []),
        ];
      const isText = column.type === "text" || column.type === "detail";
      return [
        isText ? safeCell(value) : value,
        ...(column.daysKey ? [row[column.daysKey] ?? ""] : []),
      ];
    }),
  );
  return (
    "\uFEFF" +
    [header, ...lines]
      .map((line) => line.map(csvField).join(","))
      .join("\r\n") +
    "\r\n"
  );
}

const cssText = (value: string) =>
  `"${value.replace(/["\\<>\p{Cc}]/gu, (char) => `\\${char.codePointAt(0)!.toString(16)} `)}"`;

export async function reportHtml(
  view: ReportView,
  locale: Locale,
  by: { company: string; user: string },
) {
  const t = await getTranslations({ locale });
  const text = (key: string, values?: Record<string, string>) => t(key, values);
  const e = escapeHtml;
  const { columns, rows, totals, totalCount, cards, report, notes } = view;
  const { faces, family } = await fontCss(locale);
  const printed = text("repPrinted", {
    time: formatDateTime(new Date()),
    user: by.user,
  });
  const title = textOf(view.report.title, locale);
  const amount = ({ main, khr, days }: ReturnType<typeof formatReportCell>) =>
    e(main) +
    (khr ? `<small>${e(khr)}</small>` : "") +
    (days ? `<small>${e(days.text)}</small>` : "");
  const isText = ({ type }: ReportColumn) =>
    type === "text" || type === "date" || type === "detail";
  const hasTotals = Object.keys(totals).length > 0;
  const cell = (column: ReportColumn, html: string, tag = "td") =>
    `<${tag}${isText(column) ? "" : ' class="n"'}>${html}</${tag}>`;
  const info = [
    [text("repPeriod"), reportPeriod(view, locale, text)],
    ...reportFilterText(view, locale, text),
  ];
  const totalCells = columns.map((column, index) => {
    if (totals[column.key] !== undefined)
      return cell(column, amount(formatReportCell(totals, column, locale)));
    return cell(
      column,
      index === 0
        ? e(text("repTotalLabel"))
        : index === 1 && totalCount
          ? e(textOf(totalCount, locale))
          : "",
    );
  });
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8">
<title>${e(title)}</title>
<style>${faces}
@page{size:A4;margin:14mm 12mm 16mm;
 @bottom-left{content:${cssText(printed)};font:9px ${family};color:#475569}
 @bottom-right{content:counter(page) " / " counter(pages);font:9px ${family};color:#475569}}
*{box-sizing:border-box}
body{margin:0;font:400 11px/1.5 ${family},sans-serif;color:#000;background:#fff;font-variant-numeric:tabular-nums}
header{border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px}
h1{font-size:18px;margin:2px 0 0;font-weight:600}
.muted,dt,small{color:#475569}
dl{display:flex;flex-wrap:wrap;gap:2px 20px;margin:0 0 10px}
dl div{display:flex;gap:6px}dd{margin:0;font-weight:600}
.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}
.cards div{border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px}
.cards strong{display:block;font-size:14px}
small{display:block;font-size:9px;font-weight:400}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
th{background:#f1f5f9;text-align:left;font-weight:600;font-size:10px;padding:6px;border-bottom:1px solid #94a3b8}
td{padding:4px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top}
tr{break-inside:avoid}
th.n,td.n{text-align:right;white-space:nowrap}
.total td{border-top:2px solid #0f172a;font-weight:600}
.empty{padding:16px;text-align:center;color:#475569}
</style></head><body>
<header><strong>${e(by.company)}</strong><h1>${e(title)}</h1><div class="muted">${e(printed)}</div></header>
<dl>${info.map(([label, value]) => `<div><dt>${e(label)}:</dt><dd>${e(value)}</dd></div>`).join("")}</dl>
<section class="cards">${cards.map(({ label, type, value, khr, suffix }) => `<div><span class="muted">${e(textOf(label, locale))}</span><strong>${amount(formatReportValue(type, value, khr, locale))}${suffix ? " " + e(textOf(suffix, locale)) : ""}</strong></div>`).join("")}</section>
<table><thead><tr>${columns.map((column) => cell(column, e(textOf(column.label, locale)), "th")).join("")}</tr></thead>
<tbody>${
    rows.length
      ? rows
          .map(
            (row) =>
              `<tr>${columns.map((column) => cell(column, amount(formatReportCell(row, column, locale)))).join("")}</tr>`,
          )
          .join("") +
        (hasTotals ? `<tr class="total">${totalCells.join("")}</tr>` : "")
      : `<tr><td colspan="${columns.length}" class="empty">${e(report.empty ? textOf(report.empty, locale) : text("repEmpty"))}</td></tr>`
  }</tbody></table>
${[...(report.note ? [report.note] : []), ...notes].map((note) => `<p class="muted">${e(textOf(note, locale))}</p>`).join("")}
<script>addEventListener("load",()=>document.fonts.ready.then(()=>print()))</script>
</body></html>`;
}
