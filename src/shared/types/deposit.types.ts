import type { MoneyByCurrency } from "./billing.types.ts";
import type { Currency } from "./currency.types.ts";
import type {
  LedgerPaymentMethod,
  OutstandingInvoice,
} from "./tenant-ledger.types.ts";

type Minor = string;

export type DepositTransactionType =
  "applied" | "refunded" | "forfeited" | "voided";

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
  reversalOf: string | null;
  reversed: boolean;
};

export type DepositDetail = DepositRow & {
  method: LedgerPaymentMethod | null;
  reference: string | null;
  notes: string | null;
  recordedBy: string | null;
  transactions: DepositTransactionRow[];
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
  duplicate: boolean;
  sample: boolean;
};
