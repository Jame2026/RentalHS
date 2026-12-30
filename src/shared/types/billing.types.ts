import type { Currency } from "./currency.types";

// Money crosses the API as a string of minor units (USD cents, whole riel) so
// no value passes through floating point.
export type MinorAmount = string;
export type MoneyByCurrency = Partial<Record<Currency, MinorAmount>>;

export type BillingStatus =
  "unbilled" | "billed" | "missingReadings" | "incomplete";

export type BillingIssue =
  | "missingReading"
  | "negativeConsumption"
  | "missingRate"
  | "missingExchangeRate"
  | "noTenant"
  | "negativeTotal";

export type UtilityCharge = {
  usage: string;
  unit: "kWh" | "m3" | "person" | "room";
  // Amount at the rate currency, as shown to the tenant.
  sourceMinor: MinorAmount;
  sourceCurrency: Currency;
  // Amount converted to the invoice currency.
  amountMinor: MinorAmount;
};

export type BillableContract = {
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
  status: BillingStatus;
  issues: BillingIssue[];
  rentMinor: MinorAmount;
  feesMinor: MinorAmount;
  electricity: UtilityCharge | null;
  water: UtilityCharge | null;
  chargesMinor: MinorAmount;
  discountsMinor: MinorAmount;
  totalMinor: MinorAmount;
  // The total in the other currency, or null without an exchange rate.
  otherTotal: { currency: Currency; minor: MinorAmount } | null;
  invoice: { id: string; number: string } | null;
};

export type BillingSummary = {
  period: string;
  invoicesIssued: number;
  billed: MoneyByCurrency;
  collected: MoneyByCurrency;
  outstanding: MoneyByCurrency;
};

export type BillingProperty = { id: string; name: string };

export type BillingCapabilities = {
  generate: boolean;
  applyPenalties: boolean;
  configure: boolean;
};

export type BillingContractsResponse = {
  period: string;
  propertyId: string | null;
  exchangeRate: { rate: string; date: string } | null;
  contracts: BillableContract[];
  sample: boolean;
};

export type BillingTotals = {
  rent: MoneyByCurrency;
  fees: MoneyByCurrency;
  electricity: MoneyByCurrency;
  water: MoneyByCurrency;
  charges: MoneyByCurrency;
  discounts: MoneyByCurrency;
  total: MoneyByCurrency;
  advance: MoneyByCurrency;
  due: MoneyByCurrency;
};

export type BillingPreview = {
  period: string;
  selected: number;
  eligible: string[];
  skipped: { id: string; reason: BillingStatus }[];
  totals: BillingTotals;
  contracts: BillableContract[];
};

export type GenerationOutcome =
  | "generated"
  | "alreadyBilled"
  | "missingReadings"
  | "incomplete"
  | "changed"
  | "failed";

export type BillingResult = {
  batchId?: string;
  period: string;
  total: number;
  counts: Record<GenerationOutcome, number>;
  results: {
    contractId: string;
    tenant: string;
    room: string;
    outcome: GenerationOutcome;
    invoice?: {
      id: string;
      number: string;
      totalMinor: MinorAmount;
      currency: Currency;
    };
  }[];
  sample: boolean;
};

export type BillingHistoryEntry = {
  id: string;
  at: string;
  period: string;
  generated: number;
  skipped: number;
  failed: number;
};

export type OverdueRow = {
  invoiceId: string;
  number: string;
  tenant: string;
  room: string;
  currency: Currency;
  dueDate: string;
  daysLate: number;
  balanceMinor: MinorAmount;
  // Null when no rule covers the invoice.
  penaltyMinor: MinorAmount | null;
  alreadyApplied: boolean;
};

export type PenaltyRuleView = {
  method: "fixed" | "percent" | "daily";
  amount: number;
  currency: Currency;
  graceDays: number;
  maxMinor?: number;
};

export type OverduePreview = {
  // Null property: the rule in settings, for properties without their own.
  rules: { property: string | null; rule: PenaltyRuleView }[];
  rows: OverdueRow[];
  sample: boolean;
};

export type OverdueResult = {
  applied: number;
  skipped: number;
  sample: boolean;
};

export type AutomationView = {
  enabled: boolean;
  day: number;
  time: string;
  timeZone: string;
  configured: boolean;
  lastRun: { at: string; result: string } | null;
  nextRun: string | null;
};
export type BillingPageData =
  | { state: "denied" }
  | { state: "notFound" }
  | {
      state: "ready";
      properties: BillingProperty[];
      capabilities: BillingCapabilities;
      contracts: BillingContractsResponse;
      summary: BillingSummary;
      automation: AutomationView;
    };
