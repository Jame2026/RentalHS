import { describe, expect, test } from "vitest";
import { aggregateDashboard } from "@/backend/modules/dashboard/dashboard.aggregation";
import type { DashboardSources } from "@/backend/modules/dashboard/dashboard.repository";
import {
  allocation,
  amount,
  contract,
  date,
  invoice,
  now,
  sources,
} from "./dashboard.fixtures";

type Payment = DashboardSources["allocations"][number]["payment"];
const receipt = (id: string, value: string, overrides: Partial<Payment> = {}) =>
  allocation({
    amount: amount(value),
    payment: { ...allocation().payment, id, ...overrides },
  });
const applied = (...values: string[]) =>
  values.map((value) => ({ amount: amount(value) }));

describe("populated dashboard aggregation", () => {
  test("totals bills and exact paid allocations, keeping partial, unpaid and overdue balances distinct", () => {
    const data = sources();
    data.invoices = [
      invoice({ totalMinor: 10001n, allocations: applied("25.10", "0.20") }),
      invoice({ id: "paid", totalMinor: 5000n, allocations: applied("50") }),
      invoice({
        id: "due-today",
        totalMinor: 2500n,
        dueDate: date("2026-12-15"),
        snapshot: null,
      }),
      invoice({
        id: "partial",
        totalMinor: 4000n,
        dueDate: date("2026-12-16"),
        allocations: applied("10"),
      }),
      invoice({
        id: "old",
        totalMinor: 2000n,
        issueDate: date("2025-11-01"),
        dueDate: date("2025-11-10"),
      }),
    ];
    const secondAllocation = receipt("payment-1", "0.20");
    secondAllocation.invoice = { contract: { room: { unit: "102" } } };
    data.allocations = [
      allocation(),
      secondAllocation,
      receipt("paid-receipt", "50"),
      receipt("partial-receipt", "10"),
    ];
    const result = aggregateDashboard(data, now);
    expect(result.financial).toEqual({
      currency: "USD",
      expected: 215.01,
      collected: 85.3,
      outstanding: 149.71,
      overdue: 94.71,
      overdueCount: 2,
    });
    expect(result.months.at(-1)).toMatchObject({
      month: "2026-12",
      billed: 215.01,
      collected: 85.3,
      outstanding: 129.71,
    });
    expect(result.invoices.map((row) => row.id)).toEqual([
      "old",
      "invoice-1",
      "due-today",
      "partial",
    ]);
    expect(result.invoices.find((row) => row.id === "invoice-1")).toMatchObject(
      {
        amount: 74.71,
        tenant: "Saved tenant",
        unit: "Saved room",
        status: "overdue",
        daysOverdue: 5,
      },
    );
    expect(result.invoices.find((row) => row.id === "due-today")).toMatchObject(
      {
        tenant: "Current tenant",
        unit: "101",
        status: "unpaid",
        daysOverdue: 0,
      },
    );
    expect(result.invoices.find((row) => row.id === "partial")).toMatchObject({
      amount: 30,
      status: "partial",
      daysOverdue: 0,
    });
    expect(result.payments).toHaveLength(3);
    expect(result.payments.find((row) => row.id === "payment-1")).toMatchObject(
      { amount: 25.3, unit: "101, 102", currency: "USD" },
    );
    expect(
      result.activities.filter((row) => row.id === "payment:payment-1"),
    ).toHaveLength(1);
  });

  test("groups timestamps at Phnom Penh month boundaries and uses createdAt only when paidAt is null", () => {
    const data = sources();
    data.invoices = [
      invoice({ issueDate: date("2026-11-30"), dueDate: date("2026-12-01") }),
    ];
    data.allocations = [
      receipt("before", "1.01", {
        paidAt: new Date("2026-11-30T16:59:59.999Z"),
      }),
      receipt("boundary", "2.02", { paidAt: new Date("2026-11-30T17:00:00Z") }),
      receipt("fallback", "3.03", {
        paidAt: null,
        createdAt: new Date("2026-11-30T17:00:00Z"),
      }),
    ];
    const result = aggregateDashboard(data, new Date("2026-11-30T17:00:00Z"));
    expect(result.financial).toMatchObject({
      expected: 0,
      collected: 5.05,
      outstanding: 100,
      overdue: 0,
    });
    expect(result.months.at(-2)).toMatchObject({
      month: "2026-11",
      billed: 100,
      collected: 1.01,
    });
    expect(result.months.at(-1)).toMatchObject({
      month: "2026-12",
      collected: 5.05,
    });
    expect(result.invoices[0]).toMatchObject({
      status: "unpaid",
      daysOverdue: 0,
    });
  });

  test("caps rows, not totals, and clamps overpaid balances to zero", () => {
    const data = sources();
    data.invoices = Array.from({ length: 12 }, (_, i) =>
      invoice({ id: `invoice-${i}` }),
    );
    data.invoices.push(
      invoice({ id: "overpaid", allocations: applied("101") }),
    );
    data.allocations = Array.from({ length: 12 }, (_, i) =>
      receipt(`payment-${i}`, "25.10"),
    );
    const result = aggregateDashboard(data, now);
    expect(result.invoices).toHaveLength(10);
    expect(result.payments).toHaveLength(10);
    expect(result.financial).toMatchObject({
      expected: 1300,
      outstanding: 1200,
      overdue: 1200,
      overdueCount: 12,
      collected: 301.2,
    });
  });

  test("rejects non-USD sources instead of treating USD allocations as riel", () => {
    const data = sources();
    data.invoices = [invoice({ currency: "KHR" })];
    expect(() => aggregateDashboard(data, now)).toThrow(/USD/);
    data.invoices = [];
    data.allocations = [receipt("riel", "1000", { currency: "KHR" })];
    expect(() => aggregateDashboard(data, now)).toThrow(/USD/);
  });

  test("refuses unsafe display totals", () => {
    const data = sources();
    data.invoices = [
      invoice({ totalMinor: BigInt(Number.MAX_SAFE_INTEGER) + 1n }),
    ];
    expect(() => aggregateDashboard(data, now)).toThrow(RangeError);
  });

  test("populated panels map saved contracts, maintenance and readings without demo fields", () => {
    const data = sources();
    data.contracts = [contract()];
    data.recentContracts = [contract()];
    data.readings = [
      { id: "reading", createdAt: now, meter: { room: { unit: "102" } } },
    ];
    data.maintenance = [
      {
        id: "repair",
        description: "Leaking tap",
        status: "in_progress",
        createdAt: now,
        room: { unit: "103" },
        requestedBy: { name: "Requester" },
      },
    ];
    const result = aggregateDashboard(data, now);
    expect(result.contracts[0]).toMatchObject({
      endDate: "2027-01-01",
      daysLeft: 17,
      status: "expiring",
    });
    expect(result.maintenance).toEqual([
      {
        id: "repair",
        description: "Leaking tap",
        status: "inProgress",
        date: now.toISOString(),
        unit: "103",
      },
    ]);
    expect(result.activities.map((row) => row.kind)).toEqual([
      "maintenance",
      "reading",
      "contract",
    ]);
  });
});

type Stay = DashboardSources["rooms"][number]["contracts"][number];
const stay = (overrides: Partial<Stay> = {}) => ({
  status: "active" as const,
  startDate: date("2026-01-01"),
  endDate: date("2026-11-01"),
  movedOutOn: null,
  ...overrides,
});
const room = (
  contracts: Stay[],
  overrides: Partial<DashboardSources["rooms"][number]> = {},
): DashboardSources["rooms"][number] => ({
  createdAt: date("2026-01-01"),
  archivedAt: null,
  contracts,
  ...overrides,
});

describe("dashboard occupancy", () => {
  test("active contracts remain occupied after scheduled expiry in current and historical months", () => {
    const data = sources({ rooms: [room([stay()])] });
    const result = aggregateDashboard(data, now);
    expect(result.months.at(-2)?.occupancy).toBe(100);
    expect(result.months.at(-1)?.occupancy).toBe(100);
  });

  test("a February 1 renewal keeps the room occupied on January 31", () => {
    const data = sources({
      rooms: [
        room([
          stay({ status: "expired", endDate: date("2026-01-31") }),
          stay({ startDate: date("2026-02-01") }),
        ]),
      ],
    });
    const { months } = aggregateDashboard(data, date("2026-02-01"));
    expect(months.at(-2)).toMatchObject({ month: "2026-01", occupancy: 100 });
    expect(months.at(-1)).toMatchObject({ month: "2026-02", occupancy: 100 });
  });

  test("an actual January 31 move-out excludes that day even at expiry", () => {
    const endDate = date("2026-01-31");
    const data = sources({
      rooms: [
        room([stay({ status: "expired", endDate, movedOutOn: endDate })]),
        room([stay({ status: "terminated", endDate })]),
        room([stay({ status: "transferred", endDate })]),
      ],
    });
    const { months } = aggregateDashboard(data, date("2026-02-01"));
    expect(months.at(-2)).toMatchObject({ month: "2026-01", occupancy: 0 });
  });

  test("start is inclusive, actual move-out and termination are exclusive", () => {
    const data = sources();
    data.rooms = [
      room([
        stay({ startDate: date("2026-12-15"), endDate: date("2026-12-15") }),
      ]),
      room([stay({ startDate: date("2026-12-16") })]),
      room([stay({ movedOutOn: date("2026-12-15") })]),
      room([stay({ status: "terminated", endDate: date("2026-12-15") })]),
      room([stay({ status: "expired", endDate: date("2026-12-16") })]),
      room([
        stay({ status: "transferred", endDate: date("2026-12-15") }),
        stay({ startDate: date("2026-12-15"), endDate: null }),
      ]),
    ];
    expect(aggregateDashboard(data, now).months.at(-1)?.occupancy).toBe(50);
  });

  test("historical occupancy respects local month-end, inventory creation/archive and actual closure", () => {
    const cutoff = new Date("2026-11-30T16:59:59.999Z");
    const after = new Date("2026-11-30T17:00:00Z");
    const data = sources();
    data.rooms = [
      room([stay({ endDate: null })], { createdAt: cutoff }),
      room([stay()], { createdAt: after }),
      room([], { archivedAt: cutoff }),
      room([], { archivedAt: after }),
      room([
        stay({
          status: "terminated",
          movedOutOn: date("2026-12-01"),
          endDate: date("2026-12-01"),
        }),
      ]),
      room([
        stay({
          status: "terminated",
          movedOutOn: date("2026-11-30"),
          endDate: date("2026-11-30"),
        }),
      ]),
    ];
    const result = aggregateDashboard(data, now);
    expect(result.months.at(-2)?.occupancy).toBe(50);
    expect(result.months.at(-1)?.occupancy).toBe(50);
  });
});
