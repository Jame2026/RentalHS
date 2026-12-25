import { chromium } from "playwright";
import { getTranslations } from "../../lib/translations";
import type { Locale } from "@/shared/constants/locales";
import type {
  AgreementTerms,
  ContractDetail,
  ContractRate,
} from "@/shared/types/contract.types";
import { formatRate, waterUnit } from "@/shared/utils/contract-rate";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import {
  escapeHtml,
  fontCss,
} from "../../modules/tenant-ledger/tenant-ledger.export";
import { termsFields } from "./terms";

export type Agreement = {
  contract: Pick<
    ContractDetail,
    | "reference"
    | "tenant"
    | "property"
    | "room"
    | "roomType"
    | "startDate"
    | "endDate"
    | "currency"
    | "rentMinor"
    | "waterFeeMinor"
    | "currencies"
    | "monthlyFees"
    | "electricityRate"
    | "waterRate"
    | "dueDay"
    | "defaultDueDay"
    | "defaultDueDays"
    | "deposit"
  >;
  landlord: string;
  landlordPhone: string | null;
  address: string | null;
  // The property's rules, printed after the terms.
  house: {
    rules: string;
    curfew: string | null;
    petsAllowed: boolean;
    smokingAllowed: boolean;
  } | null;
  tenantPhone: string | null;
  terms: AgreementTerms;
};

// A4 agreement: parties, room, period, money, terms and signature lines.
// Everything typed by a person is escaped.
export async function agreementHtml(
  {
    contract,
    landlord,
    landlordPhone,
    address,
    house,
    tenantPhone,
    terms,
  }: Agreement,
  locale: Locale,
  { autoPrint = false }: { autoPrint?: boolean } = {},
) {
  const t = await getTranslations({ locale });
  const e = escapeHtml;
  const { currency } = contract;
  const money = (minor: string) => formatLedgerMoney(minor, currency);
  const rate = (value: ContractRate | null, unit: string) =>
    value ? formatRate(value, unit) : "—";
  const dueDay = contract.dueDay ?? contract.defaultDueDay;
  const due = dueDay
    ? t("conDueEvery", { day: String(dueDay) })
    : t("conDueAfter", { days: String(contract.defaultDueDays) });
  const end = contract.endDate
    ? formatLedgerDate(contract.endDate)
    : t("conOpenEnded");
  const deposit = money(contract.deposit?.amountMinor ?? "0");
  const values: Record<(typeof termsFields)[number], string> = {
    tenant: contract.tenant,
    landlord,
    property: contract.property,
    room: contract.room,
    rent: money(contract.rentMinor),
    deposit,
    due,
    start: formatLedgerDate(contract.startDate),
    end,
  };
  const clauses = terms[locale]
    .replace(/\{(\w+)\}/g, (whole, key: string) =>
      Object.hasOwn(values, key) ? values[key as keyof typeof values] : whole,
    )
    .split(/\r?\n\s*\r?\n/)
    .map((clause) => clause.trim())
    .filter(Boolean);
  const list = (rows: [string, string][]) =>
    `<dl>${rows.map(([key, value]) => `<div><dt>${e(key)}</dt><dd>${e(value)}</dd></div>`).join("")}</dl>`;
  const fixedWater = contract.waterFeeMinor !== "0";
  const fees: [string, string][] = [
    [t("conRent"), money(contract.rentMinor)],
    [t("conDue"), due],
    [t("conDeposit"), deposit],
    ...(fixedWater
      ? [
          [
            t("conWaterFee"),
            formatLedgerMoney(
              contract.waterFeeMinor,
              contract.currencies.waterFee ?? currency,
            ),
          ] as [string, string],
        ]
      : []),
    ...contract.monthlyFees.map((fee): [string, string] => [
      fee.kind === "other" ? fee.description : t("conFeeKind_" + fee.kind),
      formatLedgerMoney(fee.amountMinor, fee.currency),
    ]),
    [t("conElectricityRate"), rate(contract.electricityRate, "kWh")],
    ...(fixedWater
      ? []
      : [
          [
            t("conWaterRate"),
            rate(contract.waterRate, waterUnit(contract.waterRate, t)),
          ] as [string, string],
        ]),
  ];
  const { faces, family } = await fontCss(locale);
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8">
<title>${e(t("conAgreementTitle"))} ${e(contract.reference)}</title>
<style>${faces}
@page{size:A4;margin:18mm 16mm 18mm;@bottom-left{content:"${contract.reference}";font:9px ${family};color:#475569}@bottom-right{content:counter(page) " / " counter(pages);font:9px ${family};color:#475569}}
*{box-sizing:border-box}
body{margin:0;font:400 12px/1.7 ${family},sans-serif;color:#000;background:#fff;font-variant-numeric:tabular-nums}
h1{font-size:20px;line-height:1.6;margin:0;text-align:center}
h2{font-size:13px;margin:18px 0 6px;border-bottom:1px solid #94a3b8;padding-bottom:3px;break-after:avoid}
.ref{text-align:center;color:#475569;margin:0 0 6px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 28px}
dl{margin:0}dl div{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e2e8f0;padding:3px 0;break-inside:avoid}
dt{color:#475569}dd{margin:0;font-weight:600;text-align:right;overflow-wrap:anywhere}
ol{margin:0;padding-left:22px}li{margin:0 0 6px;white-space:pre-line;break-inside:avoid;overflow-wrap:anywhere}
.rules{margin:6px 0 0;white-space:pre-line;overflow-wrap:anywhere}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:28px;break-inside:avoid}
.line{border-bottom:1px solid #000;height:64px;margin-bottom:4px}
@media screen{body{max-width:210mm;margin:0 auto;padding:18mm 16mm}}
</style></head><body>
<h1>${e(t("conAgreementTitle"))}</h1><p class="ref">${e(contract.reference)}</p>
<div class="two"><section><h2>${e(t("conLandlord"))}</h2>${list([
    [t("conName"), landlord],
    [t("conProperty"), contract.property],
    ...(address ? [[t("conAddress"), address] as [string, string]] : []),
    ...(landlordPhone
      ? [[t("conContact"), landlordPhone] as [string, string]]
      : []),
  ])}</section><section><h2>${e(t("conTenant"))}</h2>${list([
    [t("conName"), contract.tenant],
    [t("conContact"), tenantPhone ?? "—"],
  ])}</section></div>
<h2>${e(t("conRoom"))}</h2><div class="two">${list([
    [
      t("conRoom"),
      contract.room + (contract.roomType ? ` (${contract.roomType})` : ""),
    ],
  ])}${list([[t("conPeriod"), `${values.start} – ${end}`]])}</div>
<h2>${e(t("conCharges"))}</h2><div class="two">${list(fees.slice(0, Math.ceil(fees.length / 2)))}${list(fees.slice(Math.ceil(fees.length / 2)))}</div>
<h2>${e(t("conTerms"))}</h2><ol>${clauses.map((clause) => `<li>${e(clause)}</li>`).join("")}</ol>
${
  house
    ? `<h2>${e(t("propHouseRules"))}</h2>${list([
        [t("propCurfew"), house.curfew ?? t("propNoCurfew")],
        [
          t("propPets"),
          t(house.petsAllowed ? "propAllowed" : "propNotAllowed"),
        ],
        [
          t("propSmoking"),
          t(house.smokingAllowed ? "propAllowed" : "propNotAllowed"),
        ],
      ])}${house.rules ? `<p class="rules">${e(house.rules)}</p>` : ""}`
    : ""
}
<section class="sign">${[
    [t("conLandlord"), landlord],
    [t("conTenant"), contract.tenant],
  ]
    .map(
      ([role, name]) =>
        `<div>${e(role)}<div class="line"></div>${e(name)}<br>${e(t("conSignDate"))}: ____ / ____ / ________</div>`,
    )
    .join("")}</section>
${autoPrint ? `<script>addEventListener("load",()=>document.fonts.ready.then(()=>print()))</script>` : ""}
</body></html>`;
}

export async function agreementPdf(agreement: Agreement, locale: Locale) {
  const html = await agreementHtml(agreement, locale);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    return new Uint8Array(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
  } finally {
    await browser.close();
  }
}
