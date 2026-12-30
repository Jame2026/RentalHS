import type { Currency } from "./currency.types.ts";
import type {
  PaymentFilterMethod,
  PaymentUseType,
} from "../schemas/payment.schema.ts";

export type PaymentStats = {
  receivedThisMonthUsd: string;
  receivedTodayUsd: string;
  stillToCollectUsd: string;
  advancePaymentsHeldUsd: string;
};

export type PaymentMethodSummary = {
  id: string;
  method: string;
  currency: Currency;
  amount: string;
  amountUsd: string;
  referenceNo: string | null;
};

export type PaymentAllocationSummary = {
  id: string;
  useType: PaymentUseType;
  invoiceId: string | null;
  invoiceNumber: string | null;
  invoicePeriod: string | null;
  depositId: string | null;
  amountUsd: string;
  appliedFromId: string | null;
  consumedBy: { invoiceId: string; invoiceNumber: string; amountUsd: string }[];
};

export type PaymentListRow = {
  id: string;
  number: string | null;
  receiptNo: string;
  paidAt: string;
  paidDate: string;
  status: "paid" | "voided" | "pending" | "failed" | "refunded";
  tenantId: string;
  tenantName: string;
  tenantNameKm: string | null;
  roomUnit: string | null;
  propertyId: string | null;
  propertyName: string | null;
  totalUsd: string;
  totalKhr: string;
  exchangeRate: string | null;
  displayMethod: PaymentFilterMethod;
  methodLabel: string;
  referenceSummary: string | null;
  uses: PaymentUseType[];
  useSummary: string[];
};

export type PaymentDetail = PaymentListRow & {
  contractId: string | null;
  contractNumber: string | null;
  note: string | null;
  recordedByName: string | null;
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
  methods: PaymentMethodSummary[];
  allocations: PaymentAllocationSummary[];
  blockingInvoices: { invoiceId: string; invoiceNumber: string }[];
  canVoid: boolean;
};

export type PaymentPageData = {
  rows: PaymentListRow[];
  total: number;
  page: number;
  pageSize: number;
  today: string;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
  stats: PaymentStats;
  canRecord: boolean;
  canVoid: boolean;
};

export type OpenPaymentItem = {
  useType: "invoice" | "security_deposit";
  targetId: string;
  label: string;
  labelKm: string | null;
  reference: string | null;
  dueDate: string | null;
  period: string | null;
  amountOwedUsd: string;
  currency: Currency;
};

export type TenantPaymentBadge =
  | "overdue"
  | "moving_in"
  | "to_pay"
  | "advance"
  | "paid";

export type PaymentTenantOption = {
  tenantId: string;
  tenantName: string;
  tenantNameKm: string | null;
  phone: string | null;
  contractId: string;
  contractNumber: string;
  roomUnit: string;
  propertyId: string;
  propertyName: string;
  totalOwedUsd: string;
  advanceHeldUsd: string;
  isOverdue: boolean;
  statusLabel: TenantPaymentBadge;
  openItems: OpenPaymentItem[];
};

export type ReferenceDuplicateWarning = {
  method: string;
  referenceNo: string;
  receiptNo: string;
  paidDate: string;
  tenantName: string;
};

export type RecordPaymentOutcome = {
  payment: PaymentDetail;
  duplicate: boolean;
  warnings: ReferenceDuplicateWarning[];
};
