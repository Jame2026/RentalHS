import type { Currency } from "./currency.types.ts";

export type MonthPoint = {
  month: string;
  collected: number;
  billed: number;
  outstanding: number;
  occupancy: number;
};
export type FinancialSummary = {
  currency: Currency;
  expected: number;
  collected: number;
  outstanding: number;
  overdue: number;
  overdueCount: number;
};
export type PaymentRow = {
  id: string;
  tenant: string;
  unit: string;
  amount: number;
  currency: Currency;
  date: string;
  method: "cash" | "bank" | "khqr" | "aba" | "acleda" | "wing" | "other" | "security_deposit";
  status: "paid" | "partial";
};
export type InvoiceRow = {
  id: string;
  number: string;
  tenant: string;
  unit: string;
  amount: number;
  currency: Currency;
  dueDate: string;
  daysOverdue: number;
  status: "unpaid" | "partial" | "overdue";
};
export type ContractRow = {
  id: string;
  tenant: string;
  unit: string;
  endDate: string;
  daysLeft: number;
  status: "active" | "expiring";
};
export type ActivityRow = {
  id: string;
  kind: "payment" | "invoice" | "contract" | "reading" | "maintenance";
  unit: string;
  user: string;
  time: string;
};
export type MaintenanceRow = {
  id: string;
  unit: string;
  // Persisted requests have free text, not a categorized issue or priority.
  // Keep the optional legacy fields for demo and existing API consumers.
  description?: string;
  issue?: "water" | "ac" | "light" | "door";
  priority?: "high" | "medium" | "low";
  status: "open" | "inProgress" | "done";
  date: string;
};
export type NotificationItem = {
  id: string;
  kind: "overdue" | "payment" | "contract" | "inquiry";
  unit: string;
  time: string;
  unread: boolean;
};

export type FinanceOverview = {
  financial: FinancialSummary;
  months: MonthPoint[];
  payments: PaymentRow[];
  invoices: InvoiceRow[];
  contracts: ContractRow[];
  activities: ActivityRow[];
  maintenance: MaintenanceRow[];
};

export type DashboardOverview = {
  today: string;
  propertyCount: number;
  newTenants: number;
  reservedRooms: number;
  finance: FinanceOverview;
  sample: boolean;
  capabilities: { canAssign: boolean; canBill: boolean };
};

export type AccountProfile = {
  name: string;
  email: string;
  properties: string[];
  roleKey:
    "roleAdmin" | "roleOwner" | "roleManager" | "roleStaff" | "roleMember";
  workspace: boolean;
  demo: boolean;
  // The language this user picked, or null before the first choice.
  locale: "en" | "km" | null;
};
