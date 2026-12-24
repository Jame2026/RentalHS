import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { getTranslations } from "../../lib/translations";
import type { Locale } from "@/shared/constants/locales";
import {
  describeEntry,
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { localDate } from "@/shared/utils/date";
import { csvField, decimalString, safeCell } from "./tenant-ledger.calculator";
import type { LedgerStatement } from "./tenant-ledger.types";

type Translate = Awaited<ReturnType<typeof getTranslations>>;
const translate =
  (t: Translate) => (key: string, values?: Record<string, string>) =>
    t(key, values);

export function statementFileName(
  statement: LedgerStatement,
  extension: string,
) {
  const month = (statement.to ?? localDate()).slice(0, 7);
  return `tenant-ledger-${statement.tenant.code}-${month}.${extension}`;
}

// UTF-8 with BOM for Excel; ISO dates; plain decimal amounts; text cells
// guarded against formula injection.
export async function ledgerCsv(statement: LedgerStatement, locale: Locale) {
  const t = await getTranslations({ locale });
  const text = translate(t);
  const { tenant, currency } = statement;
  const amount = (minor: string) =>
    minor === "0" ? "" : decimalString(BigInt(minor), currency);
  const header = [
    "ledgerCsvDate",
    "ledgerCsvType",
    "ledgerCsvTenantId",
    "ledgerCsvTenantName",
    "ledgerCsvProperty",
    "ledgerCsvRoom",
    "ledgerColDescription",
    "ledgerColReference",
    "ledgerCsvCurrency",
    "ledgerColDebit",
    "ledgerColCredit",
    "ledgerCsvBalance",
  ].map((key) => t(key));
  const lines = statement.rows.map((row) => [
    row.date,
    safeCell(t("ledgerType_" + row.type)),
    safeCell(tenant.code),
    safeCell(tenant.name),
    safeCell(tenant.property ?? ""),
    safeCell(tenant.room ?? ""),
    safeCell(describeEntry(row, text)),
    safeCell(row.reference ?? ""),
    currency,
    amount(row.debitMinor),
    amount(row.creditMinor),
    decimalString(BigInt(row.balanceMinor), currency),
  ]);
  return (
    "\uFEFF" +
    [header, ...lines]
      .map((line) => line.map(csvField).join(","))
      .join("\r\n") +
    "\r\n"
  );
}

export const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export async function fontCss(locale: Locale) {
  const bold = await readFile(
    "src/frontend/fonts/kantumruy-pro/KantumruyPro-SemiBold.woff2",
    "base64",
  );
  const khmer = await readFile(
    "src/frontend/fonts/kantumruy-pro/KantumruyPro-Regular.woff2",
    "base64",
  );
  const inter = await readFile(
    "src/frontend/fonts/inter/Inter-Latin.woff2",
    "base64",
  );
  const family =
    locale === "km" ? "Khmer, Inter, Arial" : "Inter, Arial, Khmer";
  return {
    faces: `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${inter})}@font-face{font-family:Khmer;font-weight:600;src:url(data:font/woff2;base64,${bold})}@font-face{font-family:Khmer;font-weight:400;src:url(data:font/woff2;base64,${khmer})}`,
    family,
  };
}

// A4 landscape account statement. Every value is escaped; the table header
// repeats on each page and page numbers come from @page margin boxes.
export async function statementHtml(
  statement: LedgerStatement,
  locale: Locale,
  { autoPrint = false }: { autoPrint?: boolean } = {},
) {
  const t = await getTranslations({ locale });
  const text = translate(t);
  const e = escapeHtml;
  const { tenant, currency, totals } = statement;
  const money = (minor: string) => formatLedgerMoney(minor, currency);
  const period =
    statement.from || statement.to
      ? `${statement.from ? formatLedgerDate(statement.from) : "…"} – ${statement.to ? formatLedgerDate(statement.to) : "…"}`
      : t("ledgerAllDates");
  const generated = new Date();
  const stamp = `${formatLedgerDate(localDate(generated))} ${generated.toLocaleTimeString("en-GB", { timeZone: "Asia/Phnom_Penh", hour: "2-digit", minute: "2-digit" })}`;
  const { faces, family } = await fontCss(locale);
  const info = [
    [t("ledgerTenant"), `${tenant.name} · ${tenant.code}`],
    [t("ledgerProperty"), tenant.property ?? "—"],
    [t("ledgerRoom"), tenant.room ?? "—"],
    [t("ledgerContract"), tenant.contract ?? "—"],
    [t("ledgerStatementPeriod"), period],
    [t("ledgerCsvCurrency"), currency],
  ];
  const summary = [
    [t("ledgerOpeningBalance"), money(totals.openingMinor)],
    [t("ledgerTotalDebits"), money(totals.debitMinor)],
    [t("ledgerTotalCredits"), money(totals.creditMinor)],
    [
      t("ledgerEndingBalance"),
      `${money(totals.endingMinor)} · ${t("ledgerStatus_" + totals.status)}`,
    ],
    [t("ledgerDepositHeld"), money(totals.depositHeldMinor)],
  ];
  const rows = statement.rows
    .map(
      (row) => `<tr>
<td>${e(formatLedgerDate(row.date))}</td><td>${e(t("ledgerType_" + row.type))}</td>
<td>${e(describeEntry(row, text))}</td><td>${e(row.reference ?? "")}</td>
<td class="n">${row.debitMinor === "0" ? "" : e(money(row.debitMinor))}</td>
<td class="n">${row.creditMinor === "0" ? "" : e(money(row.creditMinor))}</td>
<td class="n b">${e(money(row.balanceMinor))}</td></tr>`,
    )
    .join("");
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8">
<title>${e(statementFileName(statement, "pdf"))}</title>
<style>${faces}
@page{size:A4 landscape;margin:14mm 12mm 16mm;
 @bottom-left{content:"${e(t("ledgerGeneratedAt", { time: stamp }))}";font:9px ${family};color:#475569}
 @bottom-right{content:counter(page) " / " counter(pages);font:9px ${family};color:#475569}}
*{box-sizing:border-box}
body{margin:0;font:400 11px/1.6 ${family},sans-serif;color:#000;background:#fff;font-variant-numeric:tabular-nums}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px}
.mark{display:inline-grid;place-items:center;width:36px;height:36px;border-radius:8px;background:#4f46e5;color:#fff;font-weight:600;margin-right:10px;vertical-align:middle}
h1{font-size:18px;margin:0;font-weight:600}
.muted{color:#475569}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:12px}
dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:0}
dt{color:#475569}dd{margin:0;font-weight:600}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
th{background:#f1f5f9;text-align:left;font-weight:600;font-size:10px;padding:6px;border-bottom:1px solid #94a3b8}
td{padding:5px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top}
tr{break-inside:avoid}
.n{text-align:right;white-space:nowrap}.b{font-weight:600}
.sign{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:40px;break-inside:avoid}
.sign div{border-top:1px solid #000;padding-top:4px}
.empty{padding:16px;text-align:center;color:#475569}
</style></head><body>
<header><div><span class="mark">R</span><strong style="font-size:14px">${e(statement.business.name)}</strong>
${statement.business.address ? `<div class="muted">${e(statement.business.address)}</div>` : ""}</div>
<div style="text-align:right"><h1>${e(t("ledgerStatementTitle"))}</h1><div class="muted">${e(t("ledgerGeneratedAt", { time: stamp }))}</div></div></header>
<div class="grid"><dl>${info.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join("")}</dl>
<dl>${summary.map(([k, v]) => `<dt>${e(k)}</dt><dd class="n" style="text-align:left">${e(v)}</dd>`).join("")}</dl></div>
<table><thead><tr><th style="width:11%">${e(t("ledgerColDate"))}</th><th style="width:13%">${e(t("ledgerColType"))}</th>
<th>${e(t("ledgerColDescription"))}</th><th style="width:13%">${e(t("ledgerColReference"))}</th>
<th class="n" style="width:10%">${e(t("ledgerColDebit"))}</th><th class="n" style="width:10%">${e(t("ledgerColCredit"))}</th>
<th class="n" style="width:11%">${e(t("ledgerColBalance"))}</th></tr></thead>
<tbody>${rows || `<tr><td colspan="7" class="empty">${e(t("ledgerEmptyRange"))}</td></tr>`}</tbody></table>
<section class="sign"><div>${e(t("ledgerPreparedBy"))}${statement.preparedBy ? ": " + e(statement.preparedBy) : ""}</div>
<div>${e(t("ledgerAuthorizedSignature"))}</div><div>${e(t("ledgerTenantSignature"))}</div></section>
${autoPrint ? `<script>addEventListener("load",()=>document.fonts.ready.then(()=>print()))</script>` : ""}
</body></html>`;
}

export async function statementPdf(statement: LedgerStatement, locale: Locale) {
  const html = await statementHtml(statement, locale);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
    });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}
