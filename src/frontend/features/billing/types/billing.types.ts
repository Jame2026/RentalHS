export type {
  AutomationView,
  BillableContract,
  BillingCapabilities,
  BillingContractsResponse,
  BillingHistoryEntry,
  BillingPreview,
  BillingProperty,
  BillingResult,
  BillingStatus,
  BillingSummary,
  GenerationOutcome,
  MoneyByCurrency,
  OverduePreview,
  OverdueResult,
} from "@/shared/types/billing.types";

export type BillingFilter = "all" | "unbilled" | "billed";

// The table shows a fifth state while a run is in progress.
export type DisplayStatus =
  import("@/shared/types/billing.types").BillingStatus | "processing";

export type BillingSelection = { period: string; propertyId: string };
