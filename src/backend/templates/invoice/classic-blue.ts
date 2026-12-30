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

const MIN_ROWS = 14;

async function styles() {
  const [fonts, muol] = await Promise.all([
    invoiceFonts(),
    readFile("src/frontend/fonts/khmer-os/KhmerOSmuollight.ttf", "base64"),
  ]);
  return `${fonts}
@font-face{font-family:'Khmer OS Muol Light';src:url(data:font/ttf;base64,${muol}) format('truetype')}
@page{size:A4;margin:10mm 12mm}
@media screen{
  html body{width:210mm;min-height:297mm;margin:0 auto;padding:10mm 12mm}
}
*{box-sizing:border-box}
body{margin:0;background:white;color:#242E80;font:400 12px/1.5 Arial,'Noto Sans Khmer',sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
p,h1,h2,dl,dd{margin:0}
p{white-space:pre-line}
small{font-size:.82em;font-weight:400}
header{position:relative;text-align:center;padding:0 80px}
header strong,h1{display:block;font-family:Arial,'Khmer OS Muol Light','Noto Sans Khmer',sans-serif}
header strong{font-size:17px;font-weight:700;line-height:1.55}
h1{font-size:15px;font-weight:400;line-height:1.9;margin-top:4px}
h2{font-size:12px;letter-spacing:.04em}
header img{position:absolute;left:0;top:0;max-width:72px;max-height:66px;object-fit:contain}
.status{position:absolute;right:0;top:0;font-weight:700;text-transform:uppercase}
.info{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:8px 0}
.info div{display:grid;grid-template-columns:48% 1fr;gap:6px}
dd{font-weight:700}
table{width:100%;border-collapse:collapse;table-layout:fixed}
thead{display:table-header-group}
tr,header,.info,footer{break-inside:avoid}
th,td{border:1px solid #515B99;padding:1px 6px;text-align:right;vertical-align:middle;height:21px;line-height:1.35}
th{text-align:center}
th small,td .en{display:block}
.no{text-align:center}
.description{text-align:left}
.description small{margin-left:6px}
.description .en,.label .en{display:inline}
.description .reading{display:block;margin:0}
.label small{margin-left:6px}
.due td:not(.side){font-size:15px;font-weight:700}
.side{text-align:left;vertical-align:top;font-size:10px}
.pay{display:flex;justify-content:space-between;gap:8px}
.pay img{flex:none;max-width:110px;max-height:120px;object-fit:contain}
footer{text-align:center;margin-top:8px}
.signatures{display:grid;grid-template-columns:repeat(3,1fr);gap:36px;padding:0 12px}
.signatures div{padding-top:40px}
.signatures b{display:block;border-top:1px solid #515B99;padding-top:4px}
.signatures small{display:block}
.thanks{margin-top:4px}
`;
}

export async function classicBlueHtml(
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
  // Khmer first, with smaller English beneath or beside it.
  const stacked = (english: string, khmer: string) =>
    language === "both" && english !== khmer
      ? `<span>${e(khmer)}</span> <small class="en" lang="en">${e(english)}</small>`
      : e(pair(english, khmer));
  const key = (name: string) => stacked(en(name), km(name));
  const blank = invoice.state === "template";
  const money = (minor: string | bigint, code = currency) =>
    blank ? "" : e(formatLedgerMoney(minor, code));
  const date = (day: string) => (day ? formatLedgerDate(day) : "");
  const [title, titleKm] = invoiceTitles[purpose];
  const headingKm = language === "en" ? "" : template?.titleKm || titleKm;
  const headingEn = language === "km" ? "" : template?.title || title;
  const property = pair(invoice.property, invoice.propertyKm);
  const business =
    pair(template?.business || "", template?.businessKm || "") || property;

  const field = (label: string, value: string) =>
    `<div><dt>${label}</dt><dd>${e(value || "—")}</dd></div>`;
  const tenantSide = [
    field(key("invcTenant"), pair(invoice.tenant, invoice.tenantKm)),
    showContact
      ? field(stacked("Phone", "ទូរស័ព្ទ"), invoice.tenantPhone || "")
      : "",
    field(key("invcProperty"), property),
    field(
      key("invcRoom"),
      [
        invoice.room,
        invoice.floor && `${pair("Floor", "ជាន់")} ${invoice.floor}`,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    field(
      stacked("Billing period", "រយៈពេលជួល"),
      invoice.period
        ? pair(
            ledgerMonth(invoice.period, en),
            ledgerMonth(invoice.period, km),
          )
        : "",
    ),
  ];
  const invoiceSide = [
    field(stacked("Invoice no.", "លេខវិក្កយបត្រ"), invoice.number),
    field(stacked("Contract no.", "លេខកិច្ចសន្យា"), invoice.contractNumber || ""),
    field(key("invcIssued"), date(invoice.issueDate)),
    field(key("invcDueDate"), date(invoice.dueDate)),
    field(
      stacked("Payment status", "ស្ថានភាពបង់ប្រាក់"),
      invoice.state === "template" || invoice.state === "draft"
        ? ""
        : pair(
            en("invcState_" + invoice.state),
            km("invcState_" + invoice.state),
          ),
    ),
  ];

  type Row = [
    description: string,
    quantity?: string,
    rate?: string,
    amount?: string,
  ];
  function lineRow(line: InvoiceLine): Row {
    const name = "invcLine_" + line.kind;
    const { quantity, readings, rate, amount } = lineText(line, pair, en, km);
    const described =
      line.description &&
      ![line.kind, en(name), km(name)].some(
        (known) => known.toLowerCase() === line.description.toLowerCase(),
      );
    // A service is known by its own name; other charges add it to the type.
    const label =
      line.kind === "fee" && described ? e(line.description) : key(name);
    const detail =
      described && !["rent", "fee", "electricity", "water"].includes(line.kind)
        ? `<small>${e(line.description)}</small>`
        : "";
    const usage = showReadings
      ? readings
          .map((text) => `<small class="reading">${e(text)}</small>`)
          .join("")
      : "";
    const converted =
      showConversion && line.sourceCurrency !== currency
        ? `<small class="en">${money(line.amountMinor)}</small>`
        : "";
    return [
      label + detail + usage,
      e(quantity),
      e(rate),
      e(amount) + converted,
    ];
  }

  const categories = ["rent", "fee", "electricity", "water"];
  const charges = invoice.lines.filter(
    ({ kind }) => kind !== "discount" && !categories.includes(kind),
  );
  const rows: Row[] = blank
    ? []
    : [
        ...categories.map((kind) => ({
          kind,
          lines: invoice.lines.filter((line) => line.kind === kind),
        })),
        { kind: "charge", lines: charges },
      ].flatMap(({ kind, lines }) =>
        lines.length
          ? lines.map(lineRow)
          : [[key("invcLine_" + kind), "—", "—", "—"] as Row],
      );
  const items = Array.from(
    { length: Math.max(MIN_ROWS, rows.length) },
    (_, index) => {
      const [description = "", quantity = "", rate = "", amount = ""] =
        rows[index] ?? [];
      return `<tr><td class="no">${String(index + 1).padStart(2, "0")}</td><td class="description">${description}</td><td>${quantity}</td><td>${rate}</td><td>${amount}</td></tr>`;
    },
  ).join("");

  const total = BigInt(invoice.totalMinor);
  const discounts = invoice.lines.reduce(
    (sum, line) =>
      line.kind === "discount" ? sum + BigInt(line.amountMinor) : sum,
    0n,
  );
  const advance = BigInt(invoice.advanceMinor || "0");
  const riel =
    currency === "KHR" ? dueMinor : otherMinor(dueMinor, "USD", exchangeRate);
  const summary: [string, string, string?][] = [
    [stacked("Subtotal", "សរុបរង"), money(total - discounts)],
    [stacked("Discount", "បញ្ចុះតម្លៃ"), money(discounts)],
    [stacked("Invoice total", "សរុបវិក្កយបត្រ"), money(total)],
    [stacked("Advance payment", "ប្រាក់បង់ជាមុន"), money(advance)],
    [
      stacked("Amount paid", "ប្រាក់បានបង់"),
      money(BigInt(invoice.paidMinor) - advance),
    ],
    [stacked("Amount due", "ប្រាក់ត្រូវបង់"), money(dueMinor), "due"],
    [
      stacked("Total in KHR", "សរុបជាប្រាក់រៀល"),
      riel === null ? (blank ? "" : "—") : money(riel, "KHR"),
    ],
  ];
  const side = [
    showConversion && exchangeRate && currency === "USD"
      ? `<p>${e(pair(en("invcExchange"), km("invcExchange")))}: $1 = ${e(plain(exchangeRate))}៛</p>`
      : "",
    payment
      ? `<div class="pay"><div><b>${e(payment.title)}</b>${payment.lines.map((line) => `<p>${e(line)}</p>`).join("")}</div>${image(payment.image, "KHQR")}</div>`
      : "",
    invoice.notes
      ? `<p><b>${e(pair("Notes", "កំណត់ចំណាំ"))}:</b> ${e(invoice.notes)}</p>`
      : "",
  ].join("");
  const totals = summary
    .map(
      ([label, amount, kind = ""], index) =>
        `<tr class="${kind}">${index ? "" : `<td class="side" colspan="2" rowspan="${summary.length}">${side}</td>`}<td class="label" colspan="2">${label}</td><td>${amount}</td></tr>`,
    )
    .join("");

  const signatures = showSignatures
    ? `<div class="signatures">${[
        ["Tenant", "អ្នកជួល"],
        ["Cashier", "អ្នកទទួលប្រាក់"],
        ["Landlord", "ម្ចាស់ផ្ទះ"],
      ]
        .map(
          ([english, khmer]) => `<div><b>${stacked(english, khmer)}</b></div>`,
        )
        .join("")}</div>`
    : "";
  const thanks = showThanks
    ? `<p class="thanks">${e(pair(template?.thanks || "Thank you!", template?.thanksKm || "សូមអរគុណ!"))}</p>`
    : "";

  return `<!doctype html><html lang="${language === "en" ? "en" : "km"}" class="classic-blue"><head><meta charset="utf-8"><title>${e(invoice.number)}</title><style>${css}</style></head><body>
<header>${image(invoice.logo, "")}${invoice.state === "draft" ? `<span class="status">${e(pair("Draft", "ព្រាង"))}</span>` : ""}
  <strong>${e(business)}</strong>${[
    invoice.address,
    showContact ? invoice.contact : "",
  ]
    .filter(Boolean)
    .map((text) => `<p>${e(text || "")}</p>`)
    .join("")}
  ${headingKm ? `<h1>${e(headingKm)}</h1>` : ""}${headingEn ? `<h2 lang="en">${e(headingEn)}</h2>` : ""}
</header>
<section class="info"><dl>${tenantSide.join("")}</dl><dl>${invoiceSide.join("")}</dl></section>
<table>
<colgroup>${[6, 39, 16, 19, 20].map((width) => `<col style="width:${width}%">`).join("")}</colgroup>
<thead><tr>${[
    ["No.", "ល.រ"],
    [en("invcDescription"), km("invcDescription")],
    ["Quantity", "បរិមាណ"],
    ["Unit Rate", "តម្លៃឯកតា"],
    [en("invcAmount"), km("invcAmount")],
  ]
    .map(([english, khmer]) => `<th>${stacked(english, khmer)}</th>`)
    .join("")}</tr></thead>
<tbody>${items}${totals}</tbody></table>
${signatures || thanks ? `<footer>${signatures}${thanks}</footer>` : ""}
</body></html>`;
}
