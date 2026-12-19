import type { Currency } from "@/shared/types/currency.types";
import type {
  LedgerRow,
  LedgerTenant,
  LedgerTotals,
} from "@/shared/types/tenant-ledger.types";

// Everything an export needs: every filtered row, already balanced.
export type LedgerStatement = {
  tenant: LedgerTenant;
  currency: Currency;
  from?: string;
  to?: string;
  totals: LedgerTotals;
  rows: LedgerRow[];
  business: { name: string; address: string | null };
  preparedBy: string | null;
};
