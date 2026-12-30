import type { BillableContract } from "./billing.types.ts";
import type { AgreementStatus } from "./agreement.types.ts";
import type { RateBasis } from "../schemas/property.schema.ts";
import type { Currency } from "./currency.types.ts";
import type { DepositStatus } from "./deposit.types.ts";
import type {
  LedgerPaymentMethod,
  OutstandingInvoice,
} from "./tenant-ledger.types.ts";

// Minor units (cents or riel) as a decimal string; never a float.
type Minor = string;

// What the screen shows. "expired" is past its end date with nobody checked
// out; "cancelled" is a renewal that never started.
export const contractStates = [
  "active",
  "scheduled",
  "expired",
  "renewed",
  "ended",
  "transferred",
  "cancelled",
  "draft",
] as const;
export type ContractState = (typeof contractStates)[number];

export type ContractAgreementSummary = {
  status: AgreementStatus;
  missingCount: number;
};

export type ContractRow = {
  id: string;
  reference: string;
  tenant: string;
  property: string;
  room: string;
  startDate: string;
  endDate: string | null;
  currency: Currency;
  rentMinor: Minor;
  state: ContractState;
  agreement: ContractAgreementSummary | null;
};

export type ContractList = {
  rows: ContractRow[];
  page: number;
  limit: number;
  total: number;
  canEditTerms: boolean;
  sample: boolean;
};

// Fees and rates that can be in another currency than the rent.
export const termAmounts = [
  "waterFee",
  "internetFee",
  "maintenanceFee",
  "trashFee",
  "electricityRate",
  "waterRate",
] as const;
export type TermCurrencies = Partial<
  Record<(typeof termAmounts)[number], Currency>
>;

// A unit price per kWh or m³. isDefault: from the property, not the contract.
export type ContractRate = {
  unitPrice: string;
  currency: Currency;
  isDefault: boolean;
  // By meter, person living there, or room. Electricity is always metered.
  basis: RateBasis;
};

// A fee on each monthly invoice. isDefault: from the property.
export type MonthlyFee = {
  kind: "water" | "trash" | "internet" | "maintenance" | "other";
  description: string;
  amountMinor: Minor;
  currency: Currency;
  isDefault: boolean;
};

export type ContractOccupant = {
  id: string;
  // Set for a person who signed; the name then comes from the tenant record.
  tenantId: string | null;
  name: string;
  relationship: string;
  contact: string | null;
  email: string | null;
  birthDate: string | null;
  // All but the last four characters hidden.
  idMasked: string | null;
  stayFrom: string;
  movedOutOn: string | null;
};

export type ContractDocument = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string | null;
  uploadedAt: string;
  current: boolean;
};

export type ContractDepositView = {
  status: DepositStatus;
  // More than one when several deposits were taken for the contract.
  count: number;
  receivedOn: string;
  method: LedgerPaymentMethod | null;
  reference: string | null;
  amountMinor: Minor;
  appliedMinor: Minor;
  refundedMinor: Minor;
  forfeitedMinor: Minor;
  heldMinor: Minor;
};

export type ContractLink = {
  id: string;
  reference: string;
  startDate: string;
  // The tenant changed rooms, so this is not a renewal.
  transferred?: boolean;
};

export type ContractEmail = {
  recipient: string;
  status: "sending" | "sent" | "failed";
  at: string;
};

export type ContractDetail = ContractRow & {
  tenantId: string;
  tenantEmail: string | null;
  roomId: string;
  roomType: string | null;
  capacity: number | null;
  daysRemaining: number | null;
  dueDay: number | null;
  // The property's due day, when the contract has none.
  defaultDueDay: number | null;
  // Days after issue when neither has a due day.
  defaultDueDays: number;
  waterFeeMinor: Minor;
  // The contract's own fees. Null uses the property's; "0" is no fee.
  internetFeeMinor: Minor | null;
  maintenanceFeeMinor: Minor | null;
  trashFeeMinor: Minor | null;
  // The currency of each amount the contract sets itself.
  currencies: TermCurrencies;
  motorbikes: number;
  cars: number;
  // Everything charged each month beside rent, usage and fixed water.
  monthlyFees: MonthlyFee[];
  // Payments the tenant made that no invoice has used yet.
  advanceMinor: Minor;
  electricityRate: ContractRate | null;
  waterRate: ContractRate | null;
  movedOutOn: string | null;
  createdBy: string | null;
  createdOn: string;
  // Sent back with an edit, so nobody overwrites a newer change.
  version: string;
  occupants: ContractOccupant[];
  occupantCount: number;
  documents: ContractDocument[];
  deposit: ContractDepositView | null;
  invoices: OutstandingInvoice[];
  meters: ContractMeter[];
  renewedFrom: ContractLink | null;
  renewedBy: ContractLink | null;
  lastEmail: ContractEmail | null;
  can: {
    manage: boolean;
    settle: boolean;
    invoice: boolean;
    revealId: boolean;
    renew: boolean;
    checkout: boolean;
  };
  // Why the agreement cannot be emailed: no tenant address, or no mail server.
  emailBlock: "address" | "setup" | null;
  sample: boolean;
};

// A meter whose usage is billed, with the reading usage is counted from.
export type ContractMeter = {
  id: string;
  serial: string;
  utility: "electricity" | "water";
  value: string | null;
  date: string | null;
};

export type ContractActionResult = {
  id: string;
  duplicate: boolean;
  sample: boolean;
};

export type ContractInvoicePreview = {
  period: string;
  // Null when the contract does not cover the month.
  contract: BillableContract | null;
  sample: boolean;
};

export type CheckoutIssue =
  | "laterInvoice"
  | "missingReading"
  | "missingRate"
  | "missingExchangeRate"
  | "negativeTotal";

export type CheckoutLine = {
  kind: string;
  description: string;
  quantity: string;
  amountMinor: Minor;
};

export type CheckoutTotals = {
  invoiceMinor: Minor;
  advanceMinor: Minor;
  appliedMinor: Minor;
  refundedMinor: Minor;
  forfeitedMinor: Minor;
  debtMinor: Minor;
};

export type CheckoutPreview = {
  currency: Currency;
  issues: CheckoutIssue[];
  lines: CheckoutLine[];
  // The month was billed before, so this invoice only covers the difference.
  billedMonth: string | null;
  // Earlier months without an invoice.
  unbilledMonths: string[];
  // Unpaid before the deposit and advance, final invoice included.
  owedMinor: Minor;
  heldMinor: Minor;
  // Advance left over; it stays as credit on the tenant's account.
  creditMinor: Minor;
  cancelsRenewal: string | null;
  totals: CheckoutTotals;
  sample: boolean;
};

export type AgreementEmailResult = ContractActionResult & {
  status: "sending" | "sent" | "failed";
};

export type AgreementTerms = { en: string; km: string };
