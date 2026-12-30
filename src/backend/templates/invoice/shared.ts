import type { InvoiceTemplate } from "@/shared/schemas/invoice-settings";
import type { InvoiceDetail, InvoiceLine } from "@/shared/types/invoice.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import {
  formatDecimal,
  subtract,
} from "../../modules/billing/billing.calculator";
import { escapeHtml as e } from "../../modules/tenant-ledger/tenant-ledger.export";

// What every invoice layout draws from.
export type DocumentInvoice = Omit<InvoiceDetail, "state"> & {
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

type Translate = (key: string, values?: Record<string, string>) => string;

export function plain(value: string, minimumDigits = 0) {
  const [whole, fraction = ""] = value.split(".");
  const rest = fraction.replace(/0+$/, "").padEnd(minimumDigits, "0");
  return BigInt(whole).toLocaleString("en-US") + (rest ? "." + rest : "");
}

export function image(src: string | null | undefined, alt: string) {
  return src && /^data:image\/[\w.+-]+[;,]/i.test(src)
    ? `<img src="${e(src)}" alt="${e(alt)}">`
    : "";
}

export function bilingual(language: DocumentInvoice["language"]) {
  return (en: string, km: string) => {
    if (language === "en" || !km || en === km) return en;
    if (language === "km" || !en) return km;
    return `${en} / ${km}`;
  };
}

// The printed quantity, meter readings and original prices of one line.
export function lineText(
  line: InvoiceLine,
  pair: (en: string, km: string) => string,
  en: Translate,
  km: Translate,
) {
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
    quantity = pair(`${count} month${count === "1" ? "" : "s"}`, `${count} ខែ`);
  }
  const readings = line.readings.map(({ previous, current }) => {
    const usage = formatDecimal(subtract(current, previous));
    return `${plain(previous)} → ${plain(current)} = ${plain(usage)} ${unit}`;
  });
  const rate =
    line.sourceCurrency === "KHR"
      ? `${plain(line.unitPrice)}៛`
      : `$${plain(line.unitPrice, 2)}`;
  const source = BigInt(line.sourceMinor);
  const amount = formatLedgerMoney(
    BigInt(line.amountMinor) < 0n && source > 0n ? -source : source,
    line.sourceCurrency,
  );
  return { quantity, readings, rate, amount };
}
