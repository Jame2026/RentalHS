import type { MoneyByCurrency } from "./billing.types.ts";
import type { Currency } from "./currency.types.ts";
import type {
  LedgerPaymentMethod,
  OutstandingInvoice,
} from "./tenant-ledger.types.ts";

// Minor units (cents or riel) as a decimal string; never a float.
type Minor = string;

export type DepositTransactionType =
  "applied" | "refunded" | "forfeited" | "voided";

// voided: recorded by mistake and cancelled in full before any settlement.
export const depositStatuses = [
  "held",
  "partially_settled",
  "settled",
  "voided",
] as const;
export type DepositStatus = (typeof depositStatuses)[number];

export type DepositRow = {
  id: string;
  tenantId: string;
  tenant: string;
  contractId: string;
  contract: string;
  property: string;
  room: string;
  receivedOn: string;
  currency: Currency;
  amountMinor: Minor;
  appliedMinor: Minor;
  refundedMinor: Minor;
  forfeitedMinor: Minor;
  remainingMinor: Minor;
  status: DepositStatus;
};

// Voided deposits count in none of these.
export type DepositSummary = {
  held: MoneyByCurrency;
  applied: MoneyByCurrency;
  refunded: MoneyByCurrency;
  forfeited: MoneyByCurrency;
};

export type DepositList = {
  rows: DepositRow[];
  page: number;
  limit: number;
  total: number;
  summary: DepositSummary;
  canManage: boolean;
  sample: boolean;
};

export type DepositTransactionRow = {
  id: string;
  type: DepositTransactionType;
  date: string;
  amountMinor: Minor;
  invoice: string | null;
  payment: string | null;
  method: LedgerPaymentMethod | null;
  reference: string | null;
  reason: string | null;
  recordedBy: string | null;
  // Set on a correction: it undoes this earlier transaction.
  reversalOf: string | null;
  reversed: boolean;
};

export type DepositDetail = DepositRow & {
  method: LedgerPaymentMethod | null;
  reference: string | null;
  notes: string | null;
  recordedBy: string | null;
  transactions: DepositTransactionRow[];
  // Unpaid invoices of the same contract and currency.
  invoices: OutstandingInvoice[];
  canManage: boolean;
  sample: boolean;
};

export type DepositContract = {
  id: string;
  reference: string;
  tenant: string;
  property: string;
  room: string;
  currency: Currency;
};

export type DepositActionResult = {
  depositId: string;
  transactionId: string | null;
  // The same form was sent before; this is the first result.
  duplicate: boolean;
  sample: boolean;
};
