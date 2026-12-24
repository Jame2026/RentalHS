import type { Currency } from "@/shared/types/currency.types";
import type { BillingIssue, BillingStatus } from "@/shared/types/billing.types";
import type { BillingPolicy } from "@/shared/schemas/billing.schema";

export type Utility = "electricity" | "water";

export type MeterInput = {
  meterId: string;
  serial: string;
  previous: string | null;
  current: string | null;
  removed?: boolean;
};

export type UtilityInput = {
  meters: MeterInput[];
  rate: { unitPrice: string; currency: Currency } | null;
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
  dueDay?: number | null;
  exchangeRate?: ExchangeRateInput;
  changeover?: boolean;
  rentUntil?: string;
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
