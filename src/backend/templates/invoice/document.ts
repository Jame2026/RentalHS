import { chromium } from "playwright";
import {
  invoiceTitles,
  type InvoiceTemplate,
} from "@/shared/schemas/invoice-settings";
import type { InvoiceDetail, InvoiceLine } from "@/shared/types/invoice.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
  ledgerMonth,
} from "@/shared/utils/ledger-text";
import { otherMinor } from "@/shared/utils/localized";
import { getTranslations } from "../../lib/translations";
import {
  formatDecimal,
  subtract,
} from "../../modules/billing/billing.calculator";
import { escapeHtml as e } from "../../modules/tenant-ledger/tenant-ledger.export";
import { invoiceStyles } from "./document.styles";
import type { PaymentBlock } from "./render";

type DocumentInvoice = Omit<InvoiceDetail, "state"> & {
  state: InvoiceDetail["state"] | "draft" | "template";
  template?: InvoiceTemplate;
  contractNumber?: string;
  floor?: string;
  tenantPhone?: string;
  contact?: string;
  logo?: string;
  notes?: string;
  advanceMinor?: string;
};

function plain(value: string, minimumDigits = 0) {
  const [whole, fraction = ""] = value.split(".");
  const rest = fraction.replace(/0+$/, "").padEnd(minimumDigits, "0");
  return BigInt(whole).toLocaleString("en-US") + (rest ? "." + rest : "");
}

function image(src: string | null | undefined, alt: string) {
  return src && /^data:image\/[\w.+-]+[;,]/i.test(src)
    ? `<img src="${e(src)}" alt="${e(alt)}">`
    : "";
}

export async function invoiceHtml(
  invoice: DocumentInvoice,
  payment: PaymentBlock | null,
) {
  const [en, km, styles] = await Promise.all([
    getTranslations({ locale: "en" }),
    getTranslations({ locale: "km" }),
    invoiceStyles(),
  ]);
  const { language, currency, exchangeRate, dueMinor, template } = invoice;
  const {
    layout = "classic",
    purpose = "monthly",
    showReadings = true,
    showConversion = true,
    showSignatures = true,
    showThanks = true,
    showContact = true,
  } = template ?? {};
  const [title, titleKm] = invoiceTitles[purpose];
  const pair = (a: string, b: string) => {
    if (language === "en" || !b || a === b) return a;
    if (language === "km" || !a) return b;
    return `${a} / ${b}`;
  };
  const t = (key: string) => pair(en(key), km(key));
  const stacked = (english: string, khmer: string) =>
    language === "both"
      ? `${e(khmer)}<small lang="en">${e(english)}</small>`
      : e(pair(english, khmer));
  const blank = invoice.state === "template";
  const money = (minor: string | bigint) =>
    blank ? "—" : formatLedgerMoney(minor, currency);
  const converted = showConversion
    ? otherMinor(dueMinor, currency, exchangeRate)
    : null;
  const property = pair(invoice.property, invoice.propertyKm);
  const business =
    pair(template?.business || "", template?.businessKm || "") || property;
  const status = blank
    ? ""
    : invoice.state === "draft"
      ? pair("Draft", "ព្រាង")
      : t("invcState_" + invoice.state);
  const date = (day: string) => (day ? formatLedgerDate(day) : "—");
  const field = (label: string, value?: string, detail?: string) =>
    `<div><dt>${e(label)}</dt><dd>${e(value || "—")}${detail ? `<small>${e(detail)}</small>` : ""}</dd></div>`;
  const month = invoice.period
    ? pair(ledgerMonth(invoice.period, en), ledgerMonth(invoice.period, km))
    : "—";

  function row(line: InvoiceLine) {
    const key = "invcLine_" + line.kind;
    const named =
      !["rent", "electricity", "water"].includes(line.kind) &&
      line.description &&
      ![line.kind, en(key), km(key)].some(
        (name) => name.toLowerCase() === line.description.toLowerCase(),
      );
    const count = plain(line.quantity);
    const unit = line.unit === "m3" ? "m³" : line.unit;
    let quantity = `${count} ${unit}`.trim();
    if (unit === "person" || unit === "room") {
      quantity = pair(
        en("usage_" + unit, { count }),
        km("usage_" + unit, { count }),
      );
    } else if (
      unit === "month" ||
      (!unit && ["rent", "fee"].includes(line.kind))
    ) {
      quantity = pair(
        `${count} month${count === "1" ? "" : "s"}`,
        `${count} ខែ`,
      );
    }
    const readings = showReadings
      ? line.readings
          .map(({ previous, current }) => {
            const usage = formatDecimal(subtract(current, previous));
            return `<small>${e(`${plain(previous)} → ${plain(current)} = ${plain(usage)} ${unit}`)}</small>`;
          })
          .join("")
      : "";
    const rate =
      line.sourceCurrency === "KHR"
        ? `${plain(line.unitPrice)}៛`
        : `$${plain(line.unitPrice, 2)}`;
    const source = BigInt(line.sourceMinor);
    const amount = formatLedgerMoney(
      BigInt(line.amountMinor) < 0n && source > 0n ? -source : source,
      line.sourceCurrency,
    );
    return `<tr><td><b>${stacked(en(key), km(key))}</b>${named ? `<small>${e(line.description)}</small>` : ""}${readings}</td>
      <td>${e(quantity)}</td><td>${e(rate)}</td><td><b>${e(amount)}</b>${showConversion && line.sourceCurrency !== currency ? `<small>${e(money(line.amountMinor))}</small>` : ""}</td></tr>`;
  }

  // Adjustments are already included in the saved total. Use signed invoice amounts, not source prices.
  let extras = 0n,
    discounts = 0n;
  for (const line of invoice.lines) {
    if (line.kind === "discount") discounts += BigInt(line.amountMinor);
    else if (["charge", "penalty", "other"].includes(line.kind))
      extras += BigInt(line.amountMinor);
  }
  const advance = BigInt(invoice.advanceMinor || "0");
  const sum = (label: string, minor: bigint, total = false) =>
    `<div class="sum${total ? " total" : ""}"><span>${e(label)}</span><span>${e(money(minor))}</span></div>`;
  const total = BigInt(invoice.totalMinor);
  const signatures = showSignatures
    ? `<div><b>${e(t("invcTenant"))}</b><b>${e(pair("Landlord", "ម្ចាស់ផ្ទះ"))}</b></div>`
    : "";
  const thanks = showThanks
    ? e(pair(template?.thanks || "Thank you!", template?.thanksKm || "សូមអរគុណ!"))
    : "";
  return `<!doctype html><html lang="${language === "en" ? "en" : "km"}" class="${e(layout)}"><head><meta charset="utf-8"><title>${e(invoice.number)}</title><style>${styles}</style></head><body>
<header>
  <div class="brand">${image(invoice.logo, "")}<div><strong>${e(business)}</strong>${[
    invoice.address,
    showContact ? invoice.contact : undefined,
  ]
    .filter(Boolean)
    .map((text) => `<p>${e(text || "")}</p>`)
    .join("")}</div></div>
  <div class="meta"><p>${e(pair("Invoice no.", "លេខវិក្កយបត្រ"))} <b>${e(invoice.number || "—")}</b></p><p>${e(t("invcIssued"))} <b>${e(date(invoice.issueDate))}</b></p><b class="status">${e(status)}</b></div>
</header>
<section class="title"><h1>${stacked(template?.title || title, template?.titleKm || titleKm)}</h1>
  <div class="navy">${e(t("invcDue"))}<strong>${e(money(dueMinor))}</strong></div></section>
<dl class="period">${field(pair("Billing period", "រយៈពេលជួល"), month)}${field(pair("Contract", "លេខកិច្ចសន្យា"), invoice.contractNumber)}${field(t("invcDueDate"), date(invoice.dueDate))}</dl>
<dl>${field(t("invcTenant"), pair(invoice.tenant, invoice.tenantKm), showContact && invoice.tenantPhone ? `${pair("Phone", "ទូរស័ព្ទ")}: ${invoice.tenantPhone}` : "")}${field(t("invcProperty"), property)}${field(t("invcRoom"), invoice.room, invoice.floor ? `${pair("Floor", "ជាន់")}: ${invoice.floor}` : "")}</dl>
<table><thead><tr><th>${stacked(en("invcDescription"), km("invcDescription"))}</th><th>${stacked("Quantity", "បរិមាណ")}</th><th>${stacked("Unit rate", "តម្លៃឯកតា")}</th><th>${stacked(en("invcAmount"), km("invcAmount"))}</th></tr></thead>
<tbody>${blank ? "<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>".repeat(4) : invoice.lines.map(row).join("")}</tbody></table>
<section class="settlement">
  <aside>${payment ? `<div><b>${e(payment.title)}</b>${payment.lines.map((line) => `<p>${e(line)}</p>`).join("")}${image(payment.image, "KHQR")}</div>` : ""}
  ${invoice.notes ? `<div><b>${e(pair("Notes", "កំណត់ចំណាំ"))}</b><p>${e(invoice.notes)}</p></div>` : ""}</aside>
  <div class="summary">
    ${sum(pair("Subtotal", "សរុបរង"), total - extras - discounts)}
    ${sum(pair("Additional charges", "ថ្លៃបន្ថែម"), extras)}
    ${sum(pair("Discounts", "បញ្ចុះតម្លៃ"), discounts)}
    ${sum(pair("Invoice total", "សរុបវិក្កយបត្រ"), total, true)}
    ${sum(pair("Advance applied", "ប្រាក់បង់ជាមុន"), advance)}
    ${sum(pair("Payments received", "ប្រាក់បានទទួល"), BigInt(invoice.paidMinor) - advance)}
    <div class="navy balance"><b>${stacked("Remaining balance", "ប្រាក់នៅសល់ត្រូវបង់")}</b><div><strong>${e(money(dueMinor))}</strong>${converted === null ? "" : e(formatLedgerMoney(converted, currency === "USD" ? "KHR" : "USD"))}</div></div>
    ${exchangeRate && converted !== null ? `<p class="rate">${e(t("invcExchange"))}: $1 = ${e(plain(exchangeRate))}៛</p>` : ""}
  </div>
</section>
${signatures || thanks ? `<footer>${signatures}${thanks}</footer>` : ""}
</body></html>`;
}

export async function invoicePdf(
  invoice: DocumentInvoice,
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
