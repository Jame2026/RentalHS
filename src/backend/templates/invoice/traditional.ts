import { readFile } from "node:fs/promises";
import { invoiceTitles } from "@/shared/schemas/invoice-settings";
import type { InvoiceLine } from "@/shared/types/invoice.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
  ledgerMonth,
} from "@/shared/utils/ledger-text";
import { otherMinor } from "@/shared/utils/localized";
import { getTranslations } from "../../lib/translations";
import { escapeHtml as e } from "../../modules/tenant-ledger/tenant-ledger.export";
import { invoiceFonts } from "./document.styles";
import type { PaymentBlock } from "./render";
import {
  bilingual,
  image,
  lineText,
  plain,
  type DocumentInvoice,
} from "./shared";

async function styles() {
  const [fonts, serifKm, serifLatin] = await Promise.all([
    invoiceFonts(),
    readFile(
      "node_modules/@fontsource-variable/noto-serif-khmer/files/noto-serif-khmer-khmer-wght-normal.woff2",
      "base64",
    ),
    readFile(
      "node_modules/@fontsource-variable/noto-serif-khmer/files/noto-serif-khmer-latin-wght-normal.woff2",
      "base64",
    ),
  ]);
  return `${fonts}
@font-face{font-family:'Noto Serif Khmer';font-weight:100 900;src:url(data:font/woff2;base64,${serifKm}) format('woff2');unicode-range:U+1780-17FF,U+19E0-19FF,U+200C-200D,U+25CC}
@font-face{font-family:'Noto Serif Khmer';font-weight:100 900;src:url(data:font/woff2;base64,${serifLatin}) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@page{size:A4;margin:8mm 10mm}
@media screen{
  html body{width:210mm;min-height:297mm;margin:0 auto;padding:8mm 10mm}
}
*{box-sizing:border-box}
body{--ink:#543D29;--beige:#F8F4EC;--line:#C8B797;margin:0;background:white;color:var(--ink);font:400 11.5px/1.45 Inter,'Noto Sans Khmer',sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
p,h1,h2,dl,dd{margin:0}
p{white-space:pre-line}
small{font-size:.82em;font-weight:400}
.frame{border:1px solid var(--line);padding:3px;min-height:279mm;display:flex;flex-direction:column}
.sheet{border:1px solid var(--line);padding:12px 16px 10px;flex:1;display:flex;flex-direction:column}
header{break-inside:avoid}
.topbar{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:8px;border-bottom:1px solid var(--ink)}
.brand{display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1}
.brand img{max-width:52px;max-height:52px;object-fit:contain;flex:none}
.brand strong{display:block;font-size:15px;font-weight:700;letter-spacing:.02em;line-height:1.35}
.brand p{font-size:10px;line-height:1.35;color:#6E5742}
.top-meta{text-align:right;font-size:10.5px;line-height:1.4;flex:none;max-width:44%}
.top-meta .status{display:inline-block;margin-top:2px;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;border:1px solid var(--line);background:var(--beige);padding:1px 7px}
.heading{text-align:center;padding:8px 0 6px}
h1{font-family:'Noto Serif Khmer','Noto Sans Khmer',serif;font-size:21px;font-weight:700;line-height:1.55;color:var(--ink)}
h2{font-family:Inter,'Noto Sans Khmer',sans-serif;font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-top:1px}
.divider{border:0;border-top:1px solid var(--line);margin:2px auto 0;width:100%}
.info-band{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;background:var(--beige);border-top:2px solid var(--ink);border-bottom:1px solid var(--line);padding:7px 12px;margin-top:8px;break-inside:avoid}
.tenant-band{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 14px;padding:7px 12px;border-bottom:1px solid var(--line);break-inside:avoid}
dt{font-size:9.5px;line-height:1.35;color:#6E5742}
dt .en{margin-left:3px}
dd{font-size:11.5px;font-weight:700;line-height:1.35;margin-top:1px}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:8px}
thead{display:table-header-group}
tr{break-inside:avoid}
th,td{border:1px solid var(--line);padding:4px 6px;vertical-align:middle;line-height:1.35}
th{background:var(--beige);color:var(--ink);font-size:10px;font-weight:700;text-align:center;padding:5px 4px}
th small{display:block;font-size:9px;font-weight:600;color:#6E5742}
td{font-size:11px;text-align:right}
td.no{text-align:center}
td.desc{text-align:left}
td.desc b{display:block;font-weight:700}
td.desc small{display:block;color:#6E5742;font-size:9.5px}
td.center{text-align:center}
td.reading{text-align:center;white-space:nowrap}
td.reading div{line-height:1.25}
td.amount{font-weight:700}
td.amount small{display:block;font-weight:400;color:#6E5742;font-size:9px}
.settlement{display:grid;grid-template-columns:46% 1fr;gap:18px;align-items:start;margin-top:10px;break-inside:avoid}
.aside{display:grid;gap:7px;font-size:10px;line-height:1.4}
.aside-box{border:1px solid var(--line);padding:6px 9px}
.aside-box b{display:block;font-size:10px;margin-bottom:2px}
.pay-row{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.pay-row img{max-width:74px;max-height:74px;object-fit:contain;flex:none;border:1px solid var(--line);padding:2px;background:white}
.summary{width:100%}
.sum{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:3px 6px;border-bottom:1px solid var(--line);font-size:10.5px}
.sum span:last-child{font-weight:600;white-space:nowrap}
.sum.total{font-weight:700;border-bottom:1px solid var(--ink);font-size:11px}
.sum.total span:last-child{font-weight:700}
.due-band{display:flex;justify-content:space-between;align-items:center;gap:12px;background:var(--beige);border-top:1px solid var(--line);border-bottom:2px solid var(--ink);padding:8px 12px;margin-top:8px;break-inside:avoid}
.due-label b{display:block;font-size:12px;font-weight:700}
.due-label small{display:block;font-size:10.5px;color:#6E5742;font-weight:600}
.due-amounts{text-align:right}
.due-amounts strong{display:block;font-size:19px;font-weight:700;line-height:1.25}
.due-amounts span{display:block;font-size:12px;font-weight:700;color:#6E5742;margin-top:1px}
.rate{text-align:right;font-size:10px;color:#6E5742;margin-top:4px}
footer{margin-top:auto;padding-top:12px;break-inside:avoid}
.signatures{display:grid;grid-template-columns:1fr 120px 1fr;gap:20px;align-items:end;text-align:center;margin-top:14px}
.sig-line{padding-top:34px}
.sig-line b{display:block;border-top:1px solid var(--ink);padding-top:4px;font-size:10.5px}
.stamp-box{border:1px dashed var(--line);height:66px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:9px;color:#6E5742;line-height:1.3}
.thanks{text-align:center;font-size:10.5px;margin-top:10px;padding-top:6px;border-top:1px solid var(--line)}
`;
}

export async function traditionalHtml(
  invoice: DocumentInvoice,
  payment: PaymentBlock | null,
) {
  const [en, km, css] = await Promise.all([
    getTranslations({ locale: "en" }),
    getTranslations({ locale: "km" }),
    styles(),
  ]);
  const { language, currency, exchangeRate, dueMinor, template } = invoice;
  const {
    purpose = "monthly",
    showReadings = true,
    showConversion = true,
    showSignatures = true,
    showThanks = true,
    showContact = true,
  } = template ?? {};
  const pair = bilingual(language);
  const inline = (english: string, khmer: string) =>
    language === "both" && english !== khmer
      ? `${e(khmer)} <span class="en" lang="en">/ ${e(english)}</span>`
      : e(pair(english, khmer));
  const stacked = (english: string, khmer: string) =>
    language === "both" && english !== khmer
      ? `${e(khmer)}<small lang="en">${e(english)}</small>`
      : e(pair(english, khmer));
  const t = (name: string) => inline(en(name), km(name));
  const blank = invoice.state === "template";
  const money = (minor: string | bigint, code = currency) =>
    blank ? "—" : e(formatLedgerMoney(minor, code));
  const date = (day: string) => (day ? formatLedgerDate(day) : "—");
  const [title, titleKm] = invoiceTitles[purpose];
  const headingKm = language === "en" ? "" : template?.titleKm || titleKm;
  const headingEn = language === "km" ? "" : template?.title || title;
  const property = pair(invoice.property, invoice.propertyKm);
  const business =
    pair(template?.business || "", template?.businessKm || "") || property;
  const status = blank
    ? pair("Draft", "ព្រាង")
    : invoice.state === "draft"
      ? pair("Draft", "ព្រាង")
      : pair(
          en("invcState_" + invoice.state),
          km("invcState_" + invoice.state),
        );
  const month = invoice.period
    ? pair(ledgerMonth(invoice.period, en), ledgerMonth(invoice.period, km))
    : "—";

  const field = (label: string, value?: string) =>
    `<div><dt>${label}</dt><dd>${e(value || "—")}</dd></div>`;

  const infoBand = [
    field(inline("Invoice no.", "លេខវិក្កយបត្រ"), invoice.number),
    field(inline("Billing period", "ខែគិតប្រាក់"), month),
    field(t("invcIssued"), date(invoice.issueDate)),
    field(t("invcDueDate"), date(invoice.dueDate)),
  ].join("");

  const tenantBand = [
    field(t("invcTenant"), pair(invoice.tenant, invoice.tenantKm)),
    field(
      inline("Phone", "លេខទូរស័ព្ទ"),
      showContact ? invoice.tenantPhone || "" : "",
    ),
    field(inline("Contract no.", "លេខកិច្ចសន្យា"), invoice.contractNumber),
    field(t("invcProperty"), property),
    field(t("invcRoom"), invoice.room),
    field(inline("Floor", "ជាន់"), invoice.floor),
  ].join("");

  function readingCells(line: InvoiceLine): [string, string] {
    if (!showReadings || !line.readings.length) return ["—", "—"];
    const previous = line.readings
      .map((pair) => `<div>${e(plain(pair.previous))}</div>`)
      .join("");
    const current = line.readings
      .map((pair) => `<div>${e(plain(pair.current))}</div>`)
      .join("");
    return [previous, current];
  }

  function renderRow(line: InvoiceLine, index: number) {
    const key = "invcLine_" + line.kind;
    const { quantity, rate, amount } = lineText(line, pair, en, km);
    const described =
      line.description &&
      ![line.kind, en(key), km(key)].some(
        (known) => known.toLowerCase() === line.description.toLowerCase(),
      );
    const titleHtml = `<b>${e(language === "both" ? km(key) : pair(en(key), km(key)))}</b>${
      language === "both" ? `<small lang="en">${e(en(key))}</small>` : ""
    }`;
    const detail = described ? `<small>${e(line.description)}</small>` : "";
    const [prev, curr] = readingCells(line);
    const converted =
      showConversion && line.sourceCurrency !== currency
        ? `<small>${money(line.amountMinor)}</small>`
        : "";
    return `<tr>
      <td class="no">${index + 1}</td>
      <td class="desc">${titleHtml}${detail}</td>
      <td class="reading">${prev}</td>
      <td class="reading">${curr}</td>
      <td class="center">${e(quantity)}</td>
      <td>${e(rate)}</td>
      <td class="amount">${e(amount)}${converted}</td>
    </tr>`;
  }

  const orderedKinds = ["rent", "fee", "electricity", "water"];
  const billableLines = blank
    ? []
    : [
        ...orderedKinds.flatMap((kind) =>
          invoice.lines.filter((line) => line.kind === kind),
        ),
        ...invoice.lines.filter(
          (line) =>
            line.kind !== "discount" && !orderedKinds.includes(line.kind),
        ),
      ];

  const previewCategories = [
    ["rent", "invcLine_rent"],
    ["fee", "invcLine_fee"],
    ["electricity", "invcLine_electricity"],
    ["water", "invcLine_water"],
    ["charge", "invcLine_charge"],
  ] as const;

  const rowsHtml = blank
    ? previewCategories
        .map(
          ([, key], index) => `<tr>
            <td class="no">${index + 1}</td>
            <td class="desc"><b>${e(language === "both" ? km(key) : pair(en(key), km(key)))}</b>${
              language === "both" ? `<small lang="en">${e(en(key))}</small>` : ""
            }</td>
            <td class="reading">—</td>
            <td class="reading">—</td>
            <td class="center">—</td>
            <td>—</td>
            <td class="amount">—</td>
          </tr>`,
        )
        .join("")
    : billableLines.map(renderRow).join("");

  const total = BigInt(invoice.totalMinor);
  const discounts = invoice.lines.reduce(
    (sum, line) =>
      line.kind === "discount" ? sum + BigInt(line.amountMinor) : sum,
    0n,
  );
  const advance = BigInt(invoice.advanceMinor || "0");
  const paidOther = BigInt(invoice.paidMinor) - advance;
  const converted = showConversion
    ? otherMinor(dueMinor, currency, exchangeRate)
    : null;
  const secondaryCode = currency === "USD" ? "KHR" : "USD";

  const sumRow = (label: string, minor: bigint, isTotal = false) =>
    `<div class="sum${isTotal ? " total" : ""}"><span>${label}</span><span>${money(minor)}</span></div>`;

  const contactLine = showContact ? invoice.contact : "";
  const aside = [
    payment
      ? `<div class="aside-box">
          <b>${e(payment.title)}</b>
          <div class="pay-row">
            <div>${payment.lines.map((line) => `<p>${e(line)}</p>`).join("")}</div>
            ${image(payment.image, "KHQR")}
          </div>
        </div>`
      : "",
    invoice.notes
      ? `<div class="aside-box"><b>${inline("Notes", "កំណត់ចំណាំ")}</b><p>${e(invoice.notes)}</p></div>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const signatures = showSignatures
    ? `<div class="signatures">
        <div class="sig-line"><b>${inline("Tenant", "អ្នកជួល")}</b></div>
        <div class="stamp-box">${stacked("Official stamp", "ត្រាផ្លូវការ")}</div>
        <div class="sig-line"><b>${inline("Landlord", "ម្ចាស់ផ្ទះ")}</b></div>
      </div>`
    : "";

  const thanks = showThanks
    ? `<p class="thanks">${inline(template?.thanks || "Thank you!", template?.thanksKm || "សូមអរគុណ!")}</p>`
    : "";

  return `<!doctype html><html lang="${language === "en" ? "en" : "km"}" class="traditional"><head><meta charset="utf-8"><title>${e(invoice.number || headingEn || headingKm)}</title><style>${css}</style></head><body>
<div class="frame"><div class="sheet">
  <header>
    <div class="topbar">
      <div class="brand">
        ${image(invoice.logo, "")}
        <div>
          <strong>${e(business || "—")}</strong>
          ${invoice.address ? `<p>${e(invoice.address)}</p>` : ""}
          ${contactLine ? `<p>${e(contactLine)}</p>` : ""}
        </div>
      </div>
      <div class="top-meta">
        <div>${inline("Invoice no.", "លេខវិក្កយបត្រ")}: <b>${e(invoice.number || "—")}</b></div>
        <span class="status">${e(status)}</span>
      </div>
    </div>
    <div class="heading">
      ${headingKm ? `<h1>${e(headingKm)}</h1>` : ""}
      ${headingEn ? `<h2 lang="en">${e(headingEn)}</h2>` : ""}
      <hr class="divider">
    </div>
  </header>

  <dl class="info-band">${infoBand}</dl>
  <dl class="tenant-band">${tenantBand}</dl>

  <table>
    <colgroup>
      <col style="width:5%">
      <col style="width:29%">
      <col style="width:12%">
      <col style="width:12%">
      <col style="width:13%">
      <col style="width:14%">
      <col style="width:15%">
    </colgroup>
    <thead><tr>
      <th>${stacked("No.", "ល.រ")}</th>
      <th>${stacked(en("invcDescription"), km("invcDescription"))}</th>
      <th>${stacked("Previous", "អំណានមុន")}</th>
      <th>${stacked("Current", "អំណានថ្មី")}</th>
      <th>${stacked("Quantity", "បរិមាណ")}</th>
      <th>${stacked("Unit Rate", "តម្លៃឯកតា")}</th>
      <th>${stacked(en("invcAmount"), km("invcAmount"))}</th>
    </tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <section class="settlement">
    <div class="aside">${aside}</div>
    <div class="summary">
      ${sumRow(inline("Subtotal", "សរុបរង"), total - discounts)}
      ${sumRow(inline("Discount", "បញ្ចុះតម្លៃ"), discounts)}
      ${sumRow(inline("Invoice total", "សរុបវិក្កយបត្រ"), total, true)}
      ${sumRow(inline("Advance payment", "ប្រាក់បង់ជាមុន"), advance)}
      ${sumRow(inline("Amount paid", "ប្រាក់បានបង់"), paidOther)}
      ${sumRow(inline("Remaining due", "ប្រាក់នៅសល់ត្រូវបង់"), BigInt(dueMinor), true)}
    </div>
  </section>

  <div class="due-band">
    <div class="due-label">
      <b>${e(language === "both" ? km("invcDue") : pair(en("invcDue"), km("invcDue")))}</b>
      ${language === "both" ? `<small lang="en">${e(en("invcDue"))}</small>` : ""}
    </div>
    <div class="due-amounts">
      <strong>${money(dueMinor)}</strong>
      ${converted !== null && !blank ? `<span>${money(converted, secondaryCode)}</span>` : ""}
    </div>
  </div>
  ${showConversion && exchangeRate ? `<p class="rate">${inline(en("invcExchange"), km("invcExchange"))}: 1 USD = ${e(plain(exchangeRate))} KHR</p>` : ""}

  ${signatures || thanks ? `<footer>${signatures}${thanks}</footer>` : ""}
</div></div>
</body></html>`;
}
