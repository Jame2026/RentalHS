import type { Currency } from "@/shared/types/currency.types";
import type { BillingIssue } from "@/shared/types/billing.types";
import { minorDigits, utilityUnits } from "./billing.constants.ts";
import type {
  Calculation,
  CalculationContext,
  ContractInput,
  Line,
  Utility,
  UtilityInput,
  UtilityResult,
} from "./billing.types";

// Exact decimal arithmetic on BigInt. A decimal is units / 10^scale.
type Decimal = { units: bigint; scale: number };

const pow10 = (n: number) => 10n ** BigInt(n);

export function parseDecimal(value: string): Decimal {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) throw new RangeError("Invalid decimal: " + value);
  const [, sign, whole, fraction = ""] = match;
  const units = BigInt(whole + fraction);
  return { units: sign ? -units : units, scale: fraction.length };
}

function align(a: Decimal, b: Decimal): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  return [
    a.units * pow10(scale - a.scale),
    b.units * pow10(scale - b.scale),
    scale,
  ];
}

export function formatDecimal({ units, scale }: Decimal) {
  const negative = units < 0n;
  const digits = (negative ? -units : units)
    .toString()
    .padStart(scale + 1, "0");
  const whole = digits.slice(0, digits.length - scale);
  const fraction = digits.slice(digits.length - scale).replace(/0+$/, "");
  return (negative ? "-" : "") + whole + (fraction ? "." + fraction : "");
}

// Division rounding half away from zero (half-up for positive amounts).
export function divideRounded(numerator: bigint, denominator: bigint) {
  if (denominator <= 0n) throw new RangeError("Denominator must be positive");
  const negative = numerator < 0n;
  const n = negative ? -numerator : numerator;
  const result = (2n * n + denominator) / (2n * denominator);
  return negative ? -result : result;
}

// A decimal amount in major units to minor units of the currency.
export function toMinor(value: string, currency: Currency) {
  const { units, scale } = parseDecimal(value);
  return divideRounded(units * pow10(minorDigits[currency]), pow10(scale));
}

export function fromMinor(minor: bigint, currency: Currency) {
  return formatDecimal({ units: minor, scale: minorDigits[currency] });
}

// quantity × unit price, rounded once to the currency's minor unit.
export function multiplyToMinor(
  quantity: string,
  unitPrice: string,
  currency: Currency,
) {
  const q = parseDecimal(quantity);
  const p = parseDecimal(unitPrice);
  return divideRounded(
    q.units * p.units * pow10(minorDigits[currency]),
    pow10(q.scale + p.scale),
  );
}

// Converts with a rate quoted as KHR per 1 USD. Returns null when a
// conversion is needed but no rate is available.
export function convert(
  minor: bigint,
  from: Currency,
  to: Currency,
  rate: string | null,
): bigint | null {
  if (from === to) return minor;
  if (!rate) return null;
  const r = parseDecimal(rate);
  if (r.units <= 0n) return null;
  // major(to) = major(from) × rate (USD→KHR) or ÷ rate (KHR→USD).
  const fromScale = pow10(minorDigits[from]);
  const toScale = pow10(minorDigits[to]);
  if (from === "USD")
    return divideRounded(minor * r.units * toScale, fromScale * pow10(r.scale));
  return divideRounded(minor * toScale * pow10(r.scale), fromScale * r.units);
}

export function subtract(current: string, previous: string): Decimal {
  const [a, b, scale] = align(parseDecimal(current), parseDecimal(previous));
  return { units: a - b, scale };
}

// Calendar bounds of a "YYYY-MM" period as YYYY-MM-DD strings.
export function periodBounds(period: string) {
  const [year, month] = period.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${period}-01`,
    end: `${period}-${String(days).padStart(2, "0")}`,
    days,
  };
}

const dayNumber = (date: string) => Date.parse(date + "T00:00:00Z") / 864e5;

// Days of the period covered by the lease, inclusive.
export function occupiedDays(
  period: string,
  startDate: string,
  endDate: string | null,
) {
  const bounds = periodBounds(period);
  const from = Math.max(dayNumber(bounds.start), dayNumber(startDate));
  const to = Math.min(
    dayNumber(bounds.end),
    endDate ? dayNumber(endDate) : Infinity,
  );
  return Math.max(0, to - from + 1);
}

function utilityCharge(
  utility: Utility,
  input: UtilityInput,
  currency: Currency,
  rate: string | null,
  issues: Set<BillingIssue>,
): { result: UtilityResult | null; line: Line | null } {
  const { flat } = input;
  if (!flat && !input.meters.length) return { result: null, line: null };
  let usage: Decimal = { units: 0n, scale: 0 };
  for (const meter of flat ? [] : input.meters) {
    if (meter.previous === null || meter.current === null) {
      issues.add("missingReading");
      continue;
    }
    const used = subtract(meter.current, meter.previous);
    if (used.units < 0n) issues.add("negativeConsumption");
    const [a, b, scale] = align(usage, used);
    usage = { units: a + b, scale };
  }
  if (!input.rate) {
    issues.add("missingRate");
    return { result: null, line: null };
  }
  const quantity = flat ? String(flat.quantity) : formatDecimal(usage);
  const unit = flat?.unit ?? utilityUnits[utility];
  const sourceCurrency = input.rate.currency;
  const sourceMinor = multiplyToMinor(
    quantity,
    input.rate.unitPrice,
    sourceCurrency,
  );
  const amountMinor = convert(sourceMinor, sourceCurrency, currency, rate);
  if (amountMinor === null) {
    issues.add("missingExchangeRate");
    return { result: null, line: null };
  }
  const result = {
    usage: quantity,
    unit,
    sourceMinor,
    sourceCurrency,
    amountMinor,
  };
  return {
    result,
    line: {
      kind: utility,
      description: utility,
      quantity,
      unitPrice: input.rate.unitPrice,
      sourceMinor,
      sourceCurrency,
      amountMinor,
      snapshot: {
        unit,
        meters: (flat ? [] : input.meters)
          .map((m) => `${m.serial}:${m.previous ?? "?"}-${m.current ?? "?"}`)
          .join(", "),
        exchangeRate: sourceCurrency === currency ? null : rate,
      },
    },
  };
}

// Invoice total = rent + fixed fees + electricity + water + approved charges
// − approved discounts, every line rounded in the invoice currency.
export function calculateContract(
  contract: ContractInput,
  { period, exchangeRate, policy }: CalculationContext,
): Calculation {
  const issues = new Set<BillingIssue>();
  const rate = (contract.exchangeRate ?? exchangeRate)?.rate ?? null;
  const { currency } = contract;
  const lines: Line[] = [];
  if (!contract.tenant) issues.add("noTenant");

  const fullRent = toMinor(contract.rent, currency);
  const { days } = periodBounds(period);
  const occupied = occupiedDays(period, contract.startDate, contract.endDate);
  const rentMinor =
    (policy.proration === "daily" || contract.changeover) && occupied < days
      ? divideRounded(fullRent * BigInt(occupied), BigInt(days))
      : fullRent;
  lines.push({
    kind: "rent",
    description: "rent",
    quantity: "1",
    unitPrice: fromMinor(rentMinor, currency),
    sourceMinor: rentMinor,
    sourceCurrency: currency,
    amountMinor: rentMinor,
    snapshot: {
      days: occupied,
      periodDays: days,
      proration: contract.changeover ? "daily" : policy.proration,
      ...(contract.changeover ? { changeover: 1 } : {}),
    },
  });

  const converted = (
    kind: Line["kind"],
    item: { description: string; amountMinor: bigint; currency: Currency },
    sign: bigint,
  ) => {
    const amount = convert(item.amountMinor, item.currency, currency, rate);
    if (amount === null) {
      issues.add("missingExchangeRate");
      return 0n;
    }
    lines.push({
      kind,
      description: item.description,
      quantity: "1",
      unitPrice: fromMinor(item.amountMinor, item.currency),
      sourceMinor: item.amountMinor,
      sourceCurrency: item.currency,
      amountMinor: sign * amount,
      snapshot: {
        exchangeRate: item.currency === currency ? null : rate,
      },
    });
    return amount;
  };

  let feesMinor = 0n;
  for (const fee of contract.fees) feesMinor += converted("fee", fee, 1n);
  let chargesMinor = 0n;
  let discountsMinor = 0n;
  for (const charge of contract.charges) {
    if (charge.kind === "discount")
      discountsMinor += converted("discount", charge, -1n);
    else chargesMinor += converted("charge", charge, 1n);
  }

  const electricity = utilityCharge(
    "electricity",
    contract.electricity,
    currency,
    rate,
    issues,
  );
  const water = utilityCharge("water", contract.water, currency, rate, issues);
  for (const { line } of [electricity, water]) if (line) lines.push(line);

  const totalMinor =
    rentMinor +
    feesMinor +
    chargesMinor -
    discountsMinor +
    (electricity.result?.amountMinor ?? 0n) +
    (water.result?.amountMinor ?? 0n);
  if (totalMinor < 0n) issues.add("negativeTotal");

  const list = [...issues];
  let status: Calculation["status"] = "unbilled";
  if (contract.invoice) status = "billed";
  else if (list.includes("missingReading")) status = "missingReadings";
  else if (list.length) status = "incomplete";

  return {
    status,
    issues: list,
    lines,
    rentMinor,
    feesMinor,
    chargesMinor,
    discountsMinor,
    electricity: electricity.result,
    water: water.result,
    totalMinor,
  };
}

// Days between the due date and today, after the grace period.
export function penaltyFor(
  rule: {
    method: "fixed" | "percent" | "daily";
    amount: number;
    graceDays: number;
    maxMinor?: number;
  },
  balanceMinor: bigint,
  daysLate: number,
) {
  const chargeable = daysLate - rule.graceDays;
  if (chargeable <= 0 || balanceMinor <= 0n) return 0n;
  let penalty = 0n;
  if (rule.method === "fixed") penalty = BigInt(rule.amount);
  else if (rule.method === "percent")
    penalty = divideRounded(balanceMinor * BigInt(rule.amount), 10000n);
  else penalty = BigInt(rule.amount) * BigInt(chargeable);
  if (rule.maxMinor !== undefined && penalty > BigInt(rule.maxMinor))
    penalty = BigInt(rule.maxMinor);
  return penalty;
}
