import type { LedgerRow } from "../types/tenant-ledger.types.ts";

type Translate = (key: string, values?: Record<string, string>) => string;

// "2026-12" -> "December 2026" in the reader's language.
export function ledgerMonth(period: string, t: Translate) {
  const [year, month] = period.split("-");
  return `${t("billingMonth" + month)} ${year}`;
}

const formatReading = (value: string) =>
  /^\d+(\.\d+)?$/.test(value)
    ? Number(value).toLocaleString("en-US", { maximumFractionDigits: 3 })
    : value;

// Water can also be charged by person or room.
const formatQuantity = (quantity: string, unit: string, t: Translate) =>
  unit === "person" || unit === "room"
    ? t("usage_" + unit, { count: formatReading(quantity) })
    : `${formatReading(quantity)} ${unit}`.trim();

// Builds the row description from its type and stored facts, so it reads
// naturally in Khmer and English. Unknown shapes fall back to stored text.
export function describeEntry(
  row: Pick<LedgerRow, "type" | "details" | "description">,
  t: Translate,
) {
  const details = row.details;
  const period = details.period ? ledgerMonth(details.period, t) : "";
  const method = details.method ? t("ledgerMethod_" + details.method) : "";
  const label = details.label ?? "";
  switch (row.type) {
    case "deposit_required":
      return details.contract
        ? t("ledgerDescDepositRequiredContract", { contract: details.contract })
        : t("ledgerDescDepositRequired");
    case "deposit_received":
      return t("ledgerDescDepositReceived");
    case "deposit_release":
      return label
        ? t("ledgerDescDepositApplied", { invoice: label })
        : t("ledgerDescDepositRelease");
    case "deposit_forfeit":
      return details.reason
        ? `${t("ledgerDescDepositForfeit")} — ${details.reason}`
        : t("ledgerDescDepositForfeit");
    case "deposit_refund":
      return t("ledgerDescDepositRefund");
    case "advance_payment":
      return method
        ? t("ledgerDescAdvanceVia", { method })
        : t("ledgerDescAdvance");
    case "payment":
      return method
        ? t("ledgerDescPaymentVia", { method })
        : t("ledgerDescPayment");
    case "rent":
      return period ? t("ledgerDescRent", { period }) : t("ledgerType_rent");
    case "electricity":
    case "water": {
      const name = t("ledgerType_" + row.type);
      const quantity = details.quantity
        ? formatQuantity(details.quantity, details.unit ?? "", t)
        : "";
      if (details.previous && details.current)
        return t("ledgerDescMeter", {
          name,
          previous: formatReading(details.previous),
          current: formatReading(details.current),
          quantity,
        });
      return quantity ? t("ledgerDescUsage", { name, quantity }) : name;
    }
    case "fee":
    case "additional_charge":
      return label && period
        ? t("ledgerDescLabelPeriod", { label, period })
        : label || row.description;
    case "penalty":
      return t("ledgerDescPenalty");
    case "discount":
      return label
        ? t("ledgerDescDiscountLabel", { label })
        : t("ledgerType_discount");
    case "payment_reversal":
    case "invoice_reversal":
    case "deposit_reversal":
    case "debit_adjustment":
    case "credit_adjustment":
    case "refund":
      return details.reason
        ? `${t("ledgerType_" + row.type)} — ${details.reason}`
        : t("ledgerType_" + row.type);
    default:
      return row.description;
  }
}

const digits = { USD: 2, KHR: 0 } as const;

// Exact display of minor units, no floating point: "$1,250.00", "-$120.00",
// "674,000៛". Western digits in both locales, as on the billing page.
export function formatLedgerMoney(
  minor: string | bigint,
  currency: "USD" | "KHR",
) {
  const value = BigInt(minor);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const scale = 10n ** BigInt(digits[currency]);
  const whole = (absolute / scale).toLocaleString("en-US");
  const fraction = digits[currency]
    ? "." + (absolute % scale).toString().padStart(digits[currency], "0")
    : "";
  const text = whole + fraction;
  return (negative ? "-" : "") + (currency === "USD" ? "$" + text : text + "៛");
}

// "2026-12-04" -> "04/12/2026".
export function formatLedgerDate(day: string) {
  const [year, month, date] = day.split("-");
  return `${date}/${month}/${year}`;
}
