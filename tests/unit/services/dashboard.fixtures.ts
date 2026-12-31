import { Prisma } from "@prisma/client";
import type { DashboardSources } from "@/backend/modules/dashboard/dashboard.repository";

export const date = (day: string) => new Date(day + "T00:00:00Z");
export const now = new Date("2026-12-15T05:00:00Z");
export const amount = (value: string) => new Prisma.Decimal(value);

export function sources(
  overrides: Partial<DashboardSources> = {},
): DashboardSources {
  return {
    invoices: [],
    allocations: [],
    rooms: [],
    contracts: [],
    recentContracts: [],
    readings: [],
    maintenance: [],
    ...overrides,
  };
}

export function contract(
  overrides: Partial<DashboardSources["contracts"][number]> = {},
): DashboardSources["contracts"][number] {
  return {
    id: "contract-1",
    startDate: date("2026-01-01"),
    endDate: date("2027-01-01"),
    createdAt: date("2026-01-01"),
    createdBy: { name: "Manager" },
    room: { unit: "101" },
    tenants: [{ tenant: { name: "Current tenant" } }],
    ...overrides,
  };
}

export function invoice(
  overrides: Partial<DashboardSources["invoices"][number]> = {},
): DashboardSources["invoices"][number] {
  return {
    id: "invoice-1",
    number: "INV-1",
    totalMinor: 10000n,
    currency: "USD",
    issueDate: date("2026-12-01"),
    dueDate: date("2026-12-10"),
    createdAt: date("2026-12-01"),
    snapshot: { tenant: "Saved tenant", room: "Saved room" },
    allocations: [],
    contract: contract(),
    ...overrides,
  };
}

export function allocation(
  overrides: Partial<DashboardSources["allocations"][number]> = {},
): DashboardSources["allocations"][number] {
  return {
    amount: amount("25.10"),
    invoice: { contract: { room: { unit: "101" } } },
    payment: {
      id: "payment-1",
      currency: "USD",
      paidAt: new Date("2026-12-05T05:00:00Z"),
      createdAt: date("2026-12-05"),
      method: "cash",
      tenant: { name: "Payer" },
      recordedBy: { name: "Cashier" },
    },
    ...overrides,
  };
}
