import type { Currency } from "@/shared/types/currency.types";
import type {
  BillableContract,
  BillingTotals,
  MoneyByCurrency,
} from "@/shared/types/billing.types";
import { utilityUnits } from "./billing.constants";
import type {
  Calculation,
  ContractInput,
  UtilityResult,
} from "./billing.types";

function utility(result: UtilityResult | null, kind: "electricity" | "water") {
  return result
    ? {
        usage: result.usage,
        unit: utilityUnits[kind],
        sourceMinor: result.sourceMinor.toString(),
        sourceCurrency: result.sourceCurrency,
        amountMinor: result.amountMinor.toString(),
      }
    : null;
}

export function toBillableContract(
  input: ContractInput,
  calc: Calculation,
): BillableContract {
  return {
    id: input.id,
    reference: input.reference,
    tenantId: input.tenantId,
    tenant: input.tenant,
    propertyId: input.propertyId,
    property: input.property,
    floor: input.floor,
    roomId: input.roomId,
    room: input.room,
    currency: input.currency,
    status: calc.status,
    issues: calc.issues,
    rentMinor: calc.rentMinor.toString(),
    feesMinor: calc.feesMinor.toString(),
    electricity: utility(calc.electricity, "electricity"),
    water: utility(calc.water, "water"),
    chargesMinor: calc.chargesMinor.toString(),
    discountsMinor: calc.discountsMinor.toString(),
    totalMinor: calc.totalMinor.toString(),
    invoice: input.invoice,
  };
}

// Sums per currency; amounts in different currencies are never added.
export class CurrencyTotals {
  private readonly sums = new Map<Currency, bigint>();
  add(currency: Currency, minor: bigint) {
    this.sums.set(currency, (this.sums.get(currency) ?? 0n) + minor);
    return this;
  }
  get(currency: Currency) {
    return this.sums.get(currency) ?? 0n;
  }
  toJSON(): MoneyByCurrency {
    return Object.fromEntries(
      [...this.sums].map(([currency, minor]) => [currency, minor.toString()]),
    );
  }
}

export function previewTotals(
  rows: { contract: BillableContract; advanceMinor?: bigint }[],
): BillingTotals {
  const keys = [
    "rent",
    "fees",
    "electricity",
    "water",
    "charges",
    "discounts",
    "total",
    "advance",
    "due",
  ] as const;
  const totals = Object.fromEntries(
    keys.map((key) => [key, new CurrencyTotals()]),
  ) as Record<(typeof keys)[number], CurrencyTotals>;
  for (const { contract: c, advanceMinor = 0n } of rows) {
    const add = (key: (typeof keys)[number], value: string | bigint) =>
      totals[key].add(c.currency, BigInt(value));
    add("rent", c.rentMinor);
    add("fees", c.feesMinor);
    add("electricity", c.electricity?.amountMinor ?? 0n);
    add("water", c.water?.amountMinor ?? 0n);
    add("charges", c.chargesMinor);
    add("discounts", c.discountsMinor);
    add("total", c.totalMinor);
    add("advance", advanceMinor);
    add("due", BigInt(c.totalMinor) - advanceMinor);
  }
  return Object.fromEntries(
    keys.map((key) => [key, totals[key].toJSON()]),
  ) as BillingTotals;
}
