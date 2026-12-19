import type {
  ActivityRow,
  ContractRow,
  FinanceOverview,
  InvoiceRow,
  MaintenanceRow,
  NotificationItem,
  PaymentRow,
} from "@/shared/types/dashboard.types";
import { recentMonths } from "@/shared/utils/date";

// Synthetic figures for UI development. Replace with invoice, payment and
// contract queries when G13 and G14 land. Names are fictional.
const collected = [
  5200, 6100, 7400, 9800, 11800, 12600, 13900, 14200, 12400, 13100, 8200,
  2711.59,
];
const billed = [
  5300, 6200, 7500, 10100, 12000, 12700, 14100, 14600, 14000, 14100, 14100,
  14100,
];
const occupancy = [52, 55, 58, 60, 61, 63, 64, 66, 67, 67, 68, 68.4];

const day = 24 * 60 * 60 * 1000;
const isoDay = (now: Date, offset: number) =>
  new Date(now.getTime() + offset * day).toISOString().slice(0, 10);

function payments(now: Date): PaymentRow[] {
  const rows: [
    string,
    string,
    number,
    PaymentRow["method"],
    PaymentRow["status"],
  ][] = [
    ["Sok Dara", "A-101", 320, "bank", "paid"],
    ["Chan Sreyneang", "A-102", 280, "cash", "paid"],
    ["Kim Vanna", "B-201", 210, "khqr", "partial"],
    ["Sam Lee", "B-202", 350, "bank", "paid"],
    ["Chea Pisey", "B-203", 380, "cash", "paid"],
    ["Heng Rithy", "C-301", 150, "khqr", "partial"],
    ["Ly Sophea", "C-302", 300, "bank", "paid"],
  ];
  return rows.map(([tenant, unit, amount, method, status], index) => ({
    id: "pay-" + (index + 1),
    tenant,
    unit,
    amount,
    currency: "USD",
    date: isoDay(now, -index),
    method,
    status,
  }));
}

function invoices(now: Date): InvoiceRow[] {
  const rows: [string, string, number, number, InvoiceRow["status"]][] = [
    ["Kim Vanna", "B-201", 1610.5, 42, "overdue"],
    ["Heng Rithy", "C-301", 2380, 35, "overdue"],
    ["Nuon Bopha", "C-303", 1950.25, 28, "overdue"],
    ["Mao Sokha", "A-104", 1720, 21, "overdue"],
    ["Pich Sreymom", "B-204", 1645.71, 14, "overdue"],
    ["Ouk Vibol", "C-304", 1499, 9, "overdue"],
    ["Seng Dalin", "A-105", 1400, 3, "overdue"],
    ["Ly Sophea", "C-302", 300, 0, "unpaid"],
  ];
  return rows.map(([tenant, unit, amount, daysOverdue, status], index) => ({
    id: "inv-" + (index + 1),
    number: "INV-2026-" + String(120 + index).padStart(4, "0"),
    tenant,
    unit,
    amount,
    currency: "USD",
    dueDate: isoDay(now, -daysOverdue),
    daysOverdue,
    status,
  }));
}

function contracts(now: Date): ContractRow[] {
  const rows: [string, string, number][] = [
    ["Chan Sreyneang", "A-102", 6],
    ["Sam Lee", "B-202", 13],
    ["Chea Pisey", "B-203", 21],
    ["Ly Sophea", "C-302", 34],
    ["Sok Dara", "A-101", 58],
  ];
  return rows.map(([tenant, unit, daysLeft], index) => ({
    id: "con-" + (index + 1),
    tenant,
    unit,
    endDate: isoDay(now, daysLeft),
    daysLeft,
    status: daysLeft <= 30 ? "expiring" : "active",
  }));
}

function activities(now: Date): ActivityRow[] {
  const rows: [ActivityRow["kind"], string, string, number][] = [
    ["payment", "A-101", "Maria Santos", 0.2],
    ["invoice", "B-201", "Maria Santos", 1.5],
    ["reading", "C-301", "Rachana Keo", 3],
    ["contract", "C-302", "Maria Santos", 26],
    ["maintenance", "A-104", "Rachana Keo", 30],
    ["payment", "B-202", "Rachana Keo", 49],
  ];
  return rows.map(([kind, unit, user, hours], index) => ({
    id: "act-" + (index + 1),
    kind,
    unit,
    user,
    time: new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString(),
  }));
}

function maintenance(now: Date): MaintenanceRow[] {
  const rows: [
    string,
    MaintenanceRow["issue"],
    MaintenanceRow["priority"],
    MaintenanceRow["status"],
    number,
  ][] = [
    ["A-104", "water", "high", "open", 0],
    ["B-203", "ac", "medium", "inProgress", -2],
    ["C-301", "light", "low", "open", -3],
    ["B-201", "door", "medium", "done", -6],
  ];
  return rows.map(([unit, issue, priority, status, offset], index) => ({
    id: "mnt-" + (index + 1),
    unit,
    issue,
    priority,
    status,
    date: isoDay(now, offset),
  }));
}

export function sampleFinance(now = new Date()): FinanceOverview {
  const months = recentMonths(12, now).map((month, index) => ({
    month,
    collected: collected[index],
    billed: billed[index],
    outstanding: Math.max(0, billed[index] - collected[index]),
    occupancy: occupancy[index],
  }));
  return {
    financial: {
      currency: "USD",
      expected: 14100,
      collected: 2711.59,
      outstanding: 12205.46,
      overdue: 12205.46,
      overdueCount: 7,
    },
    months,
    payments: payments(now),
    invoices: invoices(now),
    contracts: contracts(now),
    activities: activities(now),
    maintenance: maintenance(now),
  };
}

export function sampleNotifications(now = new Date()): NotificationItem[] {
  const hoursAgo = (hours: number) =>
    new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
  return [
    {
      id: "n1",
      kind: "overdue",
      unit: "B-201",
      time: hoursAgo(1),
      unread: true,
    },
    {
      id: "n2",
      kind: "payment",
      unit: "A-101",
      time: hoursAgo(4),
      unread: true,
    },
    {
      id: "n3",
      kind: "contract",
      unit: "A-102",
      time: hoursAgo(20),
      unread: true,
    },
    {
      id: "n4",
      kind: "payment",
      unit: "B-202",
      time: hoursAgo(48),
      unread: false,
    },
  ];
}
