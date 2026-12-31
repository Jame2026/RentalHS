import type { Prisma, PrismaClient } from "@prisma/client";
import { localDate, recentMonths } from "@/shared/utils/date";
import { aggregateDashboard } from "./dashboard.aggregation";

export type DashboardScopes = {
  invoices: string[];
  payments: string[];
  contracts: string[];
  rooms: string[];
  readings: string[];
};
type Db = Pick<
  PrismaClient,
  | "invoice"
  | "paymentAllocation"
  | "contract"
  | "room"
  | "meterReading"
  | "maintenanceRequest"
>;
const roomScope = (ids: string[]) => ({ floor: { propertyId: { in: ids } } });
const unitSelect = { select: { unit: true } } as const;
const nameSelect = { select: { name: true } } as const;
const contractRoomSelect = { select: { room: unitSelect } } as const;
const contractSelect = {
  id: true,
  startDate: true,
  endDate: true,
  createdAt: true,
  createdBy: nameSelect,
  room: unitSelect,
  tenants: {
    orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
    take: 1,
    select: { tenant: nameSelect },
  },
} satisfies Prisma.ContractSelect;
const invoiceSelect = {
  id: true,
  number: true,
  totalMinor: true,
  currency: true,
  issueDate: true,
  dueDate: true,
  createdAt: true,
  snapshot: true,
  allocations: {
    where: { payment: { status: "paid" } },
    select: { amount: true },
  },
  contract: { select: contractSelect },
} satisfies Prisma.InvoiceSelect;
const allocationSelect = {
  amount: true,
  invoice: { select: { contract: contractRoomSelect } },
  payment: {
    select: {
      id: true,
      currency: true,
      paidAt: true,
      createdAt: true,
      method: true,
      tenant: nameSelect,
      recordedBy: nameSelect,
    },
  },
} satisfies Prisma.PaymentAllocationSelect;
const maintenanceSelect = {
  id: true,
  description: true,
  status: true,
  createdAt: true,
  room: unitSelect,
  requestedBy: nameSelect,
} satisfies Prisma.MaintenanceRequestSelect;

// Separate permission scopes on every child query. No take/limit on money
// sources: limiting the tables must never cap the financial totals.
export async function readDashboardSources(
  db: Db,
  scopes: DashboardScopes,
  now: Date,
) {
  const today = new Date(localDate(now) + "T00:00:00Z");
  const firstMonth = recentMonths(12, now)[0];
  const validInvoice = {
    currency: "USD",
    status: { in: ["issued", "paid"] },
    issueDate: { lte: today },
  } satisfies Prisma.InvoiceWhereInput;
  const paymentWhere = {
    status: "paid",
    method: { not: "security_deposit" },
    currency: "USD",
    OR: [
      {
        paidAt: { gte: new Date(firstMonth + "-01T00:00:00+07:00"), lte: now },
      },
      {
        paidAt: null,
        createdAt: {
          gte: new Date(firstMonth + "-01T00:00:00+07:00"),
          lte: now,
        },
      },
    ],
  } satisfies Prisma.PaymentWhereInput;
  const occupancyContracts = {
    where: { status: { not: "draft" }, startDate: { lte: today } },
    select: { status: true, startDate: true, endDate: true, movedOutOn: true },
  } satisfies Prisma.ContractFindManyArgs;
  const [
    invoices,
    allocations,
    rooms,
    contracts,
    recentContracts,
    readings,
    maintenance,
  ] = await Promise.all([
    scopes.invoices.length
      ? db.invoice.findMany({
          where: {
            ...validInvoice,
            contract: { room: roomScope(scopes.invoices) },
          },
          select: invoiceSelect,
          orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        })
      : [],
    // Payment allocations are USD, even for KHR invoices. Report only USD
    // invoices/payments, with no invented FX conversion. Deposits/unallocated
    // cash are not collections. Invoice scope prevents cross-property leaks.
    scopes.payments.length
      ? db.paymentAllocation.findMany({
          where: {
            invoice: {
              ...validInvoice,
              contract: { room: roomScope(scopes.payments) },
            },
            payment: paymentWhere,
          },
          select: allocationSelect,
        })
      : [],
    scopes.rooms.length
      ? db.room.findMany({
          where: {
            floor: {
              ...roomScope(scopes.rooms).floor,
              property: { archivedAt: null },
            },
            createdAt: { lte: now },
          },
          select: {
            createdAt: true,
            archivedAt: true,
            contracts: occupancyContracts,
          },
        })
      : [],
    scopes.contracts.length
      ? db.contract.findMany({
          where: {
            room: roomScope(scopes.contracts),
            status: "active",
            startDate: { lte: today },
            endDate: {
              gt: today,
              lte: new Date(today.getTime() + 60 * 86_400_000),
            },
          },
          select: contractSelect,
          orderBy: [{ endDate: "asc" }, { id: "asc" }],
          take: 10,
        })
      : [],
    scopes.contracts.length
      ? db.contract.findMany({
          where: {
            room: roomScope(scopes.contracts),
            status: { not: "draft" },
            createdAt: { lte: now },
          },
          select: contractSelect,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: 10,
        })
      : [],
    scopes.readings.length
      ? db.meterReading.findMany({
          where: {
            meter: { room: roomScope(scopes.readings) },
            createdAt: { lte: now },
          },
          select: { id: true, createdAt: true, meter: contractRoomSelect },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: 10,
        })
      : [],
    // No maintenance-specific permission exists; room reads gate this panel.
    scopes.rooms.length
      ? db.maintenanceRequest.findMany({
          where: {
            room: roomScope(scopes.rooms),
            status: { not: "cancelled" },
            createdAt: { lte: now },
          },
          select: maintenanceSelect,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: 10,
        })
      : [],
  ]);
  return {
    invoices,
    allocations,
    rooms,
    contracts,
    recentContracts,
    readings,
    maintenance,
  };
}
export type DashboardSources = Awaited<ReturnType<typeof readDashboardSources>>;

export async function readDashboardFinance(
  db: Db,
  scopes: DashboardScopes,
  now: Date,
) {
  return aggregateDashboard(await readDashboardSources(db, scopes, now), now);
}
