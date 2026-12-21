import type { Currency } from "./currency.types.ts";

// Minor units (cents or riel) as a decimal string; never a float.
type Minor = string;

export const ledgerEntryTypes = [
  "deposit_required",
  "deposit_received",
  "deposit_refund",
  "deposit_release",
  "advance_payment",
  "rent",
  "electricity",
  "water",
  "fee",
  "additional_charge",
  "penalty",
  "discount",
  "payment",
  "refund",
  "debit_adjustment",
  "credit_adjustment",
  "payment_reversal",
  "invoice_reversal",
  "deposit_forfeit",
  "deposit_reversal",
] as const;
export type LedgerEntryType = (typeof ledgerEntryTypes)[number];
export type LedgerPaymentMethod =
  | "cash"
  | "aba"
  | "acleda"
  | "wing"
  | "khqr"
  | "bank"
  | "other"
  // Never chosen by a person: a held deposit paid the invoice.
  | "security_deposit";

// outstanding: the tenant owes; credit: the tenant has paid ahead.
export type BalanceStatus = "outstanding" | "settled" | "credit";

// Facts used to describe an entry in the reader's language.
export type LedgerDetails = {
  period?: string;
  unit?: string;
  quantity?: string;
  previous?: string;
  current?: string;
  method?: LedgerPaymentMethod;
  contract?: string;
  label?: string;
  reason?: string;
};

export type LedgerRow = {
  id: string;
  date: string;
  postedAt: string;
  type: LedgerEntryType;
  description: string;
  details: LedgerDetails;
  reference: string | null;
  referenceKind: "invoice" | "payment" | "deposit" | "adjustment" | null;
  currency: Currency;
  debitMinor: Minor;
  creditMinor: Minor;
  balanceMinor: Minor;
  reversed: boolean;
};

export type LedgerTenant = {
  id: string;
  code: string;
  name: string;
  property: string | null;
  room: string | null;
  contract: string | null;
  status: "active" | "former";
};

export type LedgerTotals = {
  currency: Currency;
  openingMinor: Minor;
  debitMinor: Minor;
  creditMinor: Minor;
  endingMinor: Minor;
  status: BalanceStatus;
  count: number;
  // Refundable security deposit held by the landlord at the end date. Not
  // part of the balance and never spendable credit.
  depositHeldMinor: Minor;
};

export type OutstandingInvoice = {
  id: string;
  number: string;
  dueDate: string;
  currency: Currency;
  dueMinor: Minor;
};

export type LedgerCapabilities = { recordPayment: boolean; notes: boolean };

export type LedgerSummary = {
  tenant: LedgerTenant;
  currencies: Currency[];
  totals: LedgerTotals;
  outstanding: OutstandingInvoice[];
  capabilities: LedgerCapabilities;
  sample: boolean;
};

export type LedgerPage = {
  rows: LedgerRow[];
  page: number;
  limit: number;
  total: number;
  sample: boolean;
};

export type LedgerEntryDetail = LedgerRow & {
  tenant: LedgerTenant;
  previousBalanceMinor: Minor;
  invoice: { id: string; number: string } | null;
  payment: {
    id: string;
    number: string | null;
    method: LedgerPaymentMethod;
    reference: string | null;
    receipt: string | null;
  } | null;
  recordedBy: string | null;
  notes: string | null;
  reversalOf: string | null;
  reversedBy: string | null;
};

export type RecordPaymentResult = {
  paymentId: string;
  number: string;
  receipt: string;
  appliedMinor: Minor;
  advanceMinor: Minor;
  currency: Currency;
  duplicate: boolean;
};
