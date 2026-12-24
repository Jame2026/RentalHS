import { chromium } from "playwright";
import type { InvoiceDetail } from "@/shared/types/invoice.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
  ledgerMonth,
} from "@/shared/utils/ledger-text";
import { otherMinor } from "@/shared/utils/localized";
import { getTranslations } from "../../lib/translations";
import {
  escapeHtml as e,
  fontCss,
} from "../../modules/tenant-ledger/tenant-ledger.export";
import type { PaymentBlock } from "./render";

const unitText = (unit: string) => (unit === "m3" ? "m³" : unit);
const plain = (value: string) => {
  const [whole, fraction = ""] = value.split(".");
  const rest = fraction.replace(/0+$/, "");
  return Number(whole).toLocaleString("en-US") + (rest ? "." + rest : "");
};

// The invoice in the tenant's language. "both" prints every label twice, such
// as "Electricity / ភ្លើង". Every stored value is escaped.
export async function invoiceHtml(
  invoice: InvoiceDetail,
  payment: PaymentBlock | null,
) {
  const [en, km] = await Promise.all([
    getTranslations({ locale: "en" }),
    getTranslations({ locale: "km" }),
  ]);
  const pair = (a: string, b: string) => {
    if (invoice.language === "en") return a;
    if (invoice.language === "km") return b || a;
    return a === b || !b ? a : `${a} / ${b}`;
  };
  const t = (key: string) => pair(en(key), km(key));
  const month = invoice.period
    ? pair(ledgerMonth(invoice.period, en), ledgerMonth(invoice.period, km))
    : "—";
  const { currency, exchangeRate } = invoice;
  const other = currency === "USD" ? "KHR" : "USD";
  const money = (minor: string) => formatLedgerMoney(minor, currency);
  const converted = (minor: string) => {
    const value = otherMinor(minor, currency, exchangeRate);
    return value === null ? "" : formatLedgerMoney(value, other);
  };
  const { faces, family } = await fontCss(
    invoice.language === "en" ? "en" : "km",
  );
  const info = [
    [t("invcTenant"), pair(invoice.tenant, invoice.tenantKm)],
    [t("invcProperty"), pair(invoice.property, invoice.propertyKm)],
    [t("invcRoom"), invoice.room],
    [t("invcPeriod"), month],
    [t("invcIssued"), formatLedgerDate(invoice.issueDate)],
    [t("invcDueDate"), formatLedgerDate(invoice.dueDate)],
  ];
  const rows = invoice.lines.map((line) => {
    const metered = line.kind === "electricity" || line.kind === "water";
    const named =
      ["fee", "charge", "discount"].includes(line.kind) && line.description;
    const usage = metered
      ? ["person", "room"].includes(line.unit)
        ? pair(
            en("usage_" + line.unit, { count: plain(line.quantity) }),
            km("usage_" + line.unit, { count: plain(line.quantity) }),
          )
        : `${plain(line.quantity)} ${unitText(line.unit)}`
      : "";
    const [whole, fraction] = line.unitPrice.split(".");
    const rate = metered
      ? line.sourceCurrency === "KHR"
        ? plain(line.unitPrice) + "៛"
        : "$" + whole + "." + (fraction ?? "").replace(/0+$/, "").padEnd(2, "0")
      : "";
    return `<tr><td><b>${e(t("invcLine_" + line.kind))}</b>${
      // A fee named after its kind needs no second name.
      named && named.toLowerCase() !== en("invcLine_" + line.kind).toLowerCase()
        ? `<small>${e(line.description)}</small>`
        : ""
    }</td>
<td class="n">${line.readings.map((row) => `${e(plain(row.previous))} → ${e(plain(row.current))}`).join("<br>")}</td>
<td class="n">${e(usage)}</td><td class="n">${e(rate)}</td>
<td class="n">${line.sourceCurrency === currency ? "" : `<small>${e(formatLedgerMoney(line.sourceMinor, line.sourceCurrency))}</small>`}${e(money(line.amountMinor))}</td></tr>`;
  });
  const sums = [
    ["total", t("invcTotal"), invoice.totalMinor],
    ...(invoice.paidMinor === "0"
      ? []
      : [
          ["", t("invcPaid"), invoice.paidMinor],
          ["", t("invcDue"), invoice.dueMinor],
        ]),
  ];
  return `<!doctype html><html lang="${invoice.language === "en" ? "en" : "km"}"><head><meta charset="utf-8"><title>${e(invoice.number)}</title><style>
${faces}
@page{size:A4;margin:16mm 15mm}
*{box-sizing:border-box}
body{margin:0;font:400 13px/1.7 ${family},sans-serif;color:#111827;overflow-wrap:anywhere}
header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #4f46e5;padding-bottom:12px}
h1{margin:0;font-size:24px;line-height:1.6;color:#4f46e5}
header p{margin:0}header div:last-child{text-align:right}
dl{display:grid;grid-template-columns:repeat(2,1fr);gap:8px 32px;margin:18px 0}
dl div{display:grid;grid-template-columns:44% 56%}dt{color:#4b5563}dd{margin:0;font-weight:600}
table{width:100%;border-collapse:collapse}
th{background:#eef2ff;text-align:left;font-size:12px;padding:8px;vertical-align:bottom}
td{border-bottom:1px solid #e5e7eb;padding:8px;vertical-align:top}
.n{text-align:right}small{display:block;color:#4b5563;font-size:11px}
tr,section{break-inside:avoid}
.sums{margin:14px 0 0 auto;width:62%}.sums td{border:0;padding:4px 8px}
.sums .total td{background:#eef2ff;font-size:16px;font-weight:600}
.rate{text-align:right;color:#4b5563;margin:8px}
section{margin-top:22px;border:1px solid #c7d2fe;border-radius:8px;padding:12px 16px}
section p{margin:4px 0;white-space:pre-line}section img{display:block;max-width:150px;max-height:180px;margin-top:8px}
</style></head><body>
<header><div><h1>${e(t("invcNumber"))}</h1><p>${e(pair(invoice.property, invoice.propertyKm))}</p><p>${e(invoice.address)}</p></div>
<div><p><b>${e(invoice.number)}</b></p><p>${e(t("invcState_" + invoice.state))}</p></div></header>
<dl>${info.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join("")}</dl>
<table><thead><tr><th>${e(t("invcDescription"))}</th><th class="n">${e(t("invcReadings"))}</th><th class="n">${e(t("invcUsage"))}</th><th class="n">${e(t("invcRate"))}</th><th class="n">${e(t("invcAmount"))}</th></tr></thead>
<tbody>${rows.join("")}</tbody></table>
<table class="sums">${sums
    .map(
      ([name, label, minor]) =>
        `<tr class="${name}"><td>${e(label)}</td><td class="n">${e(money(minor))}</td><td class="n">${e(converted(minor))}</td></tr>`,
    )
    .join("")}</table>
${exchangeRate ? `<p class="rate">${e(t("invcExchange"))}: $1 = ${e(plain(exchangeRate))}៛</p>` : ""}
${
  payment
    ? `<section><p><b>${e(payment.title)}</b></p>${payment.lines.map((line) => `<p>${e(line)}</p>`).join("")}${payment.image ? `<img src="${e(payment.image)}" alt="">` : ""}</section>`
    : ""
}
</body></html>`;
}

export async function invoicePdf(
  invoice: InvoiceDetail,
  payment: PaymentBlock | null,
) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // Fonts and the picture are inside the page, so nothing is requested.
    await page.setContent(await invoiceHtml(invoice, payment), {
      waitUntil: "load",
    });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    return new Uint8Array(
      await page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
      }),
    );
  } finally {
    await browser.close();
  }
}
