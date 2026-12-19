export type {
  BalanceStatus,
  LedgerEntryDetail,
  LedgerPage,
  LedgerRow,
  LedgerSummary,
  LedgerTenant,
  LedgerTotals,
  OutstandingInvoice,
  RecordPaymentResult,
} from "@/shared/types/tenant-ledger.types";
export type { RecordPaymentInput } from "@/shared/schemas/tenant-ledger.schema";
import type { Currency } from "@/shared/types/currency.types";

// Filters as they appear in the URL. Empty strings mean "not set".
export type LedgerFilters = {
  from: string;
  to: string;
  currency: Currency | "";
  page: number;
  limit: number;
};
