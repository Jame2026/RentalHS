import type { Currency } from "@/shared/types/currency.types";
import type { BillingIssue, BillingStatus } from "@/shared/types/billing.types";
import type { BillingPolicy } from "@/shared/schemas/billing.schema";

export type Utility = "electricity" | "water";

export type MeterInput = {
  meterId: string;
  serial: string;
  // Decimal strings. Previous is the reading before current on the same meter.
  previous: string | null;
  current: string | null;
  // Taken out of service during the period.
  removed?: boolean;
};

export type UtilityInput = {
  meters: MeterInput[];
  rate: { unitPrice: string; currency: Currency } | null;
  // Charged by this quantity instead of by meter.
  flat?: { unit: "person" | "room"; quantity: number };
};

export type FeeInput = {
  description: string;
  amountMinor: bigint;
  currency: Currency;
};

export type ChargeInput = FeeInput & {
  id: string;
  kind: "charge" | "discount";
};

// Everything the calculator needs for one contract and period, already
// loaded and scoped by the repository.
export type ContractInput = {
  id: string;
  reference: string;
  tenantId: string;
  tenant: string;
  tenantKm?: string;
  propertyId: string;
  property: string;
  floor: string;
  roomId: string;
  room: string;
  currency: Currency;
  rent: string;
  startDate: string;
  endDate: string | null;
  fees: FeeInput[];
  charges: ChargeInput[];
  electricity: UtilityInput;
  water: UtilityInput;
  invoice: { id: string; number: string } | null;
  // Day of the month payment is due; the policy decides when empty.
  dueDay?: number | null;
  // The business's own rate for the period. Without one the default applies.
  exchangeRate?: ExchangeRateInput;
  // The contract was renewed during this month, so it is billed by the day.
  // The new contract carries the month's fees and utilities.
  changeover?: boolean;
};

export type ExchangeRateInput = { rate: string; date: string } | null;

export type CalculationContext = {
  period: string;
  exchangeRate: ExchangeRateInput;
  policy: BillingPolicy;
};

export type LineKind =
  "rent" | "fee" | "electricity" | "water" | "charge" | "discount";

export type Line = {
  kind: LineKind;
  description: string;
  quantity: string;
  unitPrice: string;
  sourceMinor: bigint;
  sourceCurrency: Currency;
  // Signed amount in the invoice currency; discounts are negative.
  amountMinor: bigint;
  snapshot: Record<string, string | number | null>;
};

export type UsageUnit = "kWh" | "m3" | "person" | "room";

export type UtilityResult = {
  usage: string;
  unit: UsageUnit;
  sourceMinor: bigint;
  sourceCurrency: Currency;
  amountMinor: bigint;
};

export type Calculation = {
  status: BillingStatus;
  issues: BillingIssue[];
  lines: Line[];
  rentMinor: bigint;
  feesMinor: bigint;
  chargesMinor: bigint;
  discountsMinor: bigint;
  electricity: UtilityResult | null;
  water: UtilityResult | null;
  totalMinor: bigint;
};
