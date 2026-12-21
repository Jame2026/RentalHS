import type { Currency } from "./currency.types.ts";

export type MonthPoint = {
  month: string; // YYYY-MM in Asia/Phnom_Penh
  collected: number;
  billed: number;
  outstanding: number;
  occupancy: number; // percent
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
  date: string; // YYYY-MM-DD
  method: "cash" | "bank" | "khqr";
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
  time: string; // ISO timestamp
};
export type MaintenanceRow = {
  id: string;
  unit: string;
  issue: "water" | "ac" | "light" | "door";
  priority: "high" | "medium" | "low";
  status: "open" | "inProgress" | "done";
  date: string;
};
export type NotificationItem = {
  id: string;
  kind: "overdue" | "payment" | "contract";
  unit: string;
  time: string;
  unread: boolean;
};

// Figures that need invoices and payments (G13, G14). Sample until then.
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
  today: string; // ISO timestamp from the server
  propertyCount: number;
  newTenants: number;
  reservedRooms: number;
  maintenanceRooms: number;
  finance: FinanceOverview;
  sample: boolean;
  capabilities: { canAssign: boolean; canBill: boolean };
};

export type AccountProfile = {
  name: string;
  email: string;
  properties: string[]; // names the account may open
  roleKey:
    "roleAdmin" | "roleOwner" | "roleManager" | "roleStaff" | "roleMember";
  demo: boolean;
};
