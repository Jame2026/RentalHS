import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Principal } from "@/backend/auth/roles";

const mocks = vi.hoisted(() => ({
  demo: { demo: false },
  auth: vi.fn<() => Promise<Principal>>(),
  renew: vi.fn(),
  list: vi.fn().mockResolvedValue([]),
  count: vi.fn().mockResolvedValue(0),
  propertyCount: vi.fn().mockResolvedValue(0),
  invoices: vi.fn().mockResolvedValue([]),
  allocations: vi.fn().mockResolvedValue([]),
  rooms: vi.fn().mockResolvedValue([]),
  contracts: vi.fn().mockResolvedValue([]),
  readings: vi.fn().mockResolvedValue([]),
  maintenance: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/backend/config/application", () => ({ application: mocks.demo }));
vi.mock("@/backend/guards/require-auth", () => ({ requireAuth: mocks.auth }));
vi.mock("@/backend/modules/contracts/contract.rollover", () => ({
  startDueRenewals: mocks.renew,
}));
vi.mock("@/backend/modules/rooms/room.repository", () => ({
  rentals: { list: mocks.list, countNewContracts: mocks.count },
}));
vi.mock("@/backend/database/prisma", () => ({
  prisma: {
    property: { count: mocks.propertyCount },
    invoice: { findMany: mocks.invoices },
    paymentAllocation: { findMany: mocks.allocations },
    room: { findMany: mocks.rooms },
    contract: { findMany: mocks.contracts },
    meterReading: { findMany: mocks.readings },
    maintenanceRequest: { findMany: mocks.maintenance },
  },
}));
import { getDashboardData } from "@/backend/modules/dashboard/dashboard.service";
import { prisma } from "@/backend/database/prisma";
import { readDashboardSources } from "@/backend/modules/dashboard/dashboard.repository";
import { allocation, amount, date, invoice, now } from "./dashboard.fixtures";

const scope = (ids: string[]) => ({ floor: { propertyId: { in: ids } } });
const actor = (
  memberships: Principal["memberships"] = new Map(),
): Principal => ({
  userId: "viewer",
  organizationId: "org",
  ownsOrganization: false,
  memberships,
});
beforeEach(() => {
  vi.resetAllMocks();
  for (const mock of [
    mocks.list,
    mocks.invoices,
    mocks.allocations,
    mocks.rooms,
    mocks.contracts,
    mocks.readings,
    mocks.maintenance,
  ])
    mock.mockResolvedValue([]);
  mocks.renew.mockResolvedValue(0);
  mocks.count.mockResolvedValue(0);
  mocks.propertyCount.mockResolvedValue(0);
  mocks.demo.demo = false;
  mocks.auth.mockResolvedValue(actor());
});

describe("dashboard service", () => {
  test("an authenticated empty account gets zeros, never samples", async () => {
    const { overview, rentals } = await getDashboardData(now);
    expect(overview.sample).toBe(false);
    expect(rentals).toEqual([]);
    expect(overview.finance.financial).toEqual({
      currency: "USD",
      expected: 0,
      collected: 0,
      outstanding: 0,
      overdue: 0,
      overdueCount: 0,
    });
    for (const key of [
      "payments",
      "invoices",
      "contracts",
      "activities",
      "maintenance",
    ] as const)
      expect(overview.finance[key]).toEqual([]);
    expect(overview.finance.months).toHaveLength(12);
    expect(
      overview.finance.months.every(
        (point) =>
          point.billed === 0 &&
          point.collected === 0 &&
          point.outstanding === 0 &&
          point.occupancy === 0,
      ),
    ).toBe(true);
  });

  test("explicit demo remains synthetic and never authenticates or queries", async () => {
    mocks.demo.demo = true;
    expect((await getDashboardData(now)).overview.sample).toBe(true);
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.renew).not.toHaveBeenCalled();
    expect(mocks.invoices).not.toHaveBeenCalled();
  });

  test("authentication errors propagate without data fallback", async () => {
    mocks.auth.mockRejectedValueOnce(new Error("unauthorized"));
    await expect(getDashboardData(now)).rejects.toThrow("unauthorized");
    expect(mocks.renew).not.toHaveBeenCalled();
    expect(mocks.invoices).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  test("authenticated dashboard starts due renewals before rental and contract reads", async () => {
    mocks.auth.mockResolvedValue(actor(new Map([["property", "owner"]])));
    mocks.renew.mockResolvedValueOnce(1);
    await getDashboardData(now);
    expect(mocks.auth).toHaveBeenCalledBefore(mocks.renew);
    expect(mocks.renew).toHaveBeenCalledExactlyOnceWith(prisma);
    expect(mocks.renew).toHaveBeenCalledBefore(mocks.list);
    expect(mocks.renew).toHaveBeenCalledBefore(mocks.count);
    expect(mocks.renew).toHaveBeenCalledBefore(mocks.contracts);
  });

  test("a failed rollover prevents dashboard reads", async () => {
    mocks.auth.mockResolvedValue(actor(new Map([["property", "owner"]])));
    const failure = new Error("Renewal failed");
    mocks.renew.mockRejectedValueOnce(failure);
    await expect(getDashboardData(now)).rejects.toBe(failure);
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.propertyCount).not.toHaveBeenCalled();
    expect(mocks.rooms).not.toHaveBeenCalled();
    expect(mocks.contracts).not.toHaveBeenCalled();
    expect(mocks.invoices).not.toHaveBeenCalled();
  });

  test("populated paid allocations settle bills; voided/refunded/pending/failed payments do not", async () => {
    mocks.auth.mockResolvedValue(actor(new Map([["property", "owner"]])));
    const candidates = [
      { status: "paid", value: "25.10" },
      { status: "voided", value: "74.90" },
      { status: "refunded", value: "15.00" },
      { status: "pending", value: "10.00" },
      { status: "failed", value: "5.00" },
    ];
    // Model the selected relation using the actual query predicate, not a
    // canned empty response. voidPayment marks payments voided and reverses
    // their ledger entries; the retained allocation must no longer settle it.
    mocks.invoices.mockImplementation((query: InvoiceAllocationQuery) => {
      const status = query.select.allocations.where.payment.status;
      const allocations = candidates
        .filter((part) => part.status === status)
        .map((part) => ({ amount: amount(part.value) }));
      return [invoice({ allocations })];
    });
    mocks.allocations.mockImplementation((query: PaidAllocationQuery) => {
      return candidates
        .filter((part) => part.status === query.where.payment.status)
        .map((part) => allocation({ amount: amount(part.value) }));
    });
    const { overview } = await getDashboardData(now);
    expect(overview.sample).toBe(false);
    expect(overview.finance.financial).toEqual({
      currency: "USD",
      expected: 100,
      collected: 25.1,
      outstanding: 74.9,
      overdue: 74.9,
      overdueCount: 1,
    });
    expect(overview.finance.invoices[0]).toMatchObject({
      amount: 74.9,
      status: "overdue",
    });
    expect(overview.finance.payments).toHaveLength(1);
    expect(overview.finance.payments[0].amount).toBe(25.1);
  });

  test("membership permissions scope bills/contracts separately from staff collections and rooms", async () => {
    mocks.auth.mockResolvedValue(
      actor(
        new Map([
          ["staff-property", "staff"],
          ["owner-property", "owner"],
        ]),
      ),
    );
    await getDashboardData(now);
    expect(mocks.list).toHaveBeenCalledWith([
      "owner-property",
      "staff-property",
    ]);
    expect(mocks.invoices).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          contract: { room: scope(["owner-property"]) },
        }),
      }),
    );
    expect(mocks.contracts).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ room: scope(["owner-property"]) }),
      }),
    );
    expect(mocks.allocations).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          invoice: expect.objectContaining({
            contract: { room: scope(["owner-property", "staff-property"]) },
          }),
        }),
      }),
    );
  });

  test.each([
    "invoices",
    "allocations",
    "rooms",
    "contracts",
    "readings",
    "maintenance",
    "list",
    "count",
    "propertyCount",
  ] as const)(
    "%s database failures propagate unchanged, without sample fallback",
    async (source) => {
      mocks.auth.mockResolvedValue(actor(new Map([["property", "owner"]])));
      const failure = new Error(`Database unavailable: ${source}`);
      mocks[source].mockRejectedValueOnce(failure);
      await expect(getDashboardData(now)).rejects.toBe(failure);
    },
  );
});

// Minimal query shapes consumed by the synthetic relation-filtering fixture.
type InvoiceAllocationQuery = {
  select: { allocations: { where: { payment: { status?: string } } } };
};
type PaidAllocationQuery = { where: { payment: { status?: string } } };

const scopes = {
  invoices: ["billing-property"],
  payments: ["cash-property"],
  contracts: ["lease-property"],
  rooms: ["room-property"],
  readings: ["reading-property"],
};

describe("dashboard repository query boundaries (mocked DB)", () => {
  test("empty scopes issue no child queries", async () => {
    const empty = {
      invoices: [],
      payments: [],
      contracts: [],
      rooms: [],
      readings: [],
    };
    const result = await readDashboardSources(prisma, empty, now);
    expect(Object.values(result).every((rows) => rows.length === 0)).toBe(true);
    for (const mock of [
      mocks.invoices,
      mocks.allocations,
      mocks.rooms,
      mocks.contracts,
      mocks.readings,
      mocks.maintenance,
    ])
      expect(mock).not.toHaveBeenCalled();
  });

  test("money queries enforce USD, paid allocations, valid invoices, separate scopes and uncapped totals", async () => {
    await readDashboardSources(prisma, scopes, now);
    const validInvoice = {
      currency: "USD",
      status: { in: ["issued", "paid"] },
      issueDate: { lte: date("2026-12-15") },
    };
    const invoiceQuery = mocks.invoices.mock.calls[0][0];
    expect(invoiceQuery.where).toEqual({
      ...validInvoice,
      contract: { room: scope(scopes.invoices) },
    });
    expect(invoiceQuery.select.allocations).toEqual({
      where: { payment: { status: "paid" } },
      select: { amount: true },
    });
    expect(invoiceQuery).not.toHaveProperty("take");
    const allocationQuery = mocks.allocations.mock.calls[0][0];
    expect(allocationQuery.where.invoice).toEqual({
      ...validInvoice,
      contract: { room: scope(scopes.payments) },
    });
    expect(allocationQuery.where.payment).toEqual({
      status: "paid",
      currency: "USD",
      method: { not: "security_deposit" },
      OR: [
        { paidAt: { gte: new Date("2025-12-31T17:00:00Z"), lte: now } },
        {
          paidAt: null,
          createdAt: { gte: new Date("2025-12-31T17:00:00Z"), lte: now },
        },
      ],
    });
    expect(allocationQuery).not.toHaveProperty("take");
  });

  test("occupancy, contracts, readings and maintenance each use their own property scope and date limits", async () => {
    const boundaryNow = new Date("2026-12-14T17:00:00Z");
    await readDashboardSources(prisma, scopes, boundaryNow);
    const roomQuery = mocks.rooms.mock.calls[0][0];
    expect(roomQuery.where).toEqual({
      floor: { ...scope(scopes.rooms).floor, property: { archivedAt: null } },
      createdAt: { lte: boundaryNow },
    });
    expect(roomQuery.select.contracts).toEqual({
      where: {
        status: { not: "draft" },
        startDate: { lte: date("2026-12-15") },
      },
      select: {
        status: true,
        startDate: true,
        endDate: true,
        movedOutOn: true,
      },
    });
    expect(roomQuery).not.toHaveProperty("take");
    const contractQuery = mocks.contracts.mock.calls[0][0];
    expect(contractQuery.where).toEqual({
      room: scope(scopes.contracts),
      status: "active",
      startDate: { lte: date("2026-12-15") },
      endDate: { gt: date("2026-12-15"), lte: date("2027-02-13") },
    });
    expect(contractQuery.take).toBe(10);
    expect(mocks.contracts.mock.calls[1][0].where).toEqual({
      room: scope(scopes.contracts),
      status: { not: "draft" },
      createdAt: { lte: boundaryNow },
    });
    expect(mocks.readings.mock.calls[0][0].where).toEqual({
      meter: { room: scope(scopes.readings) },
      createdAt: { lte: boundaryNow },
    });
    expect(mocks.maintenance.mock.calls[0][0].where).toEqual({
      room: scope(scopes.rooms),
      status: { not: "cancelled" },
      createdAt: { lte: boundaryNow },
    });
  });
});
