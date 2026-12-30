import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../errors/app-error";
import type { ContractInput } from "./billing.types";

const state = vi.hoisted(() => ({
  demo: false,
  scope: ["property-a"] as string[] | null,
}));

vi.mock("../../config/application", () => ({
  application: {
    get demo() {
      return state.demo;
    },
  },
}));
const tx = vi.hoisted(() => ({
  auditLog: { create: vi.fn(async () => ({ id: "batch" })) },
}));
const logActivity = vi.hoisted(() => vi.fn());
vi.mock("../audit-logs/activity.service", () => ({ logActivity }));
vi.mock("../../database/prisma", () => ({
  prisma: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) },
}));
vi.mock("../contracts/contract.rollover", () => ({
  startDueRenewals: vi.fn(async () => 0),
}));
vi.mock("./billing.policy", () => ({
  requireBillingScope: vi.fn(
    async (_permission: string, propertyId?: string) => {
      if (!state.scope) throw new AppError("FORBIDDEN");
      if (propertyId && !state.scope.includes(propertyId))
        throw new AppError("NOT_FOUND");
      return {
        userId: "manager-a",
        propertyIds: propertyId ? [propertyId] : state.scope,
      };
    },
  ),
}));

const contract = (
  id: string,
  extra: Partial<ContractInput> = {},
): ContractInput => ({
  id,
  reference: "RC-" + id,
  tenantId: "t-" + id,
  tenant: "Tenant " + id,
  propertyId: "property-a",
  property: "A",
  floor: "1",
  roomId: "r-" + id,
  room: "A-" + id,
  currency: "USD",
  rent: "120.00",
  startDate: "2026-01-01",
  endDate: null,
  fees: [],
  charges: [],
  electricity: { meters: [], rate: null },
  water: { meters: [], rate: null },
  invoice: null,
  ...extra,
});

const repository = vi.hoisted(() => ({
  loadContracts: vi.fn(),
  loadExchangeRate: vi.fn(async () => ({ rate: "4000", date: "2026-11-01" })),
  loadPolicy: vi.fn(async () => ({
    proration: "full",
    applyAdvance: false,
    dueDays: 7,
  })),
  loadPeriodInvoices: vi.fn(async (): Promise<unknown[]> => []),
}));
vi.mock("./billing.repository", () => repository);

const generator = vi.hoisted(() => ({ generateInvoiceBatch: vi.fn() }));
vi.mock("./billing.generator", async (original) => ({
  ...(await original<object>()),
  generateInvoiceBatch: generator.generateInvoiceBatch,
}));

const service = await import("./billing.service");

beforeEach(() => {
  vi.clearAllMocks();
  state.demo = false;
  state.scope = ["property-a"];
  repository.loadContracts.mockImplementation(
    async (
      _db: unknown,
      propertyIds: string[],
      _period: string,
      ids?: string[],
    ) =>
      [
        contract("1"),
        contract("2", { invoice: { id: "i2", number: "INV-2" } }),
        contract("3", {
          water: {
            meters: [
              { meterId: "m", serial: "m", previous: "1", current: null },
            ],
            rate: { unitPrice: "1", currency: "USD" },
          },
        }),
      ].filter(
        (row) =>
          propertyIds.includes(row.propertyId) &&
          (!ids || ids.includes(row.id)),
      ),
  );
});

describe("billing service", () => {
  it("counts a deposit applied to a bill as paid but not collected", async () => {
    const part = (amount: string, method: string) => ({
      amount,
      payment: { method },
    });
    repository.loadPeriodInvoices.mockResolvedValueOnce([
      {
        currency: "USD",
        totalMinor: 12000n,
        allocations: [part("50", "cash"), part("60", "security_deposit")],
      },
    ]);
    const summary = await service.getBillingSummary({ period: "2026-11" });
    expect(summary.collected).toEqual({ USD: "5000" });
    expect(summary.outstanding).toEqual({ USD: "1000" });
  });

  it("lists contracts with calculated status and string amounts", async () => {
    const result = await service.listBillableContracts({ period: "2026-11" });
    expect(
      result.contracts.map((row) => [row.id, row.status, row.totalMinor]),
    ).toEqual([
      ["1", "unbilled", "12000"],
      ["2", "billed", "12000"],
      ["3", "missingReadings", "12000"],
    ]);
    expect(result.sample).toBe(false);
  });

  it("previews only eligible contracts in the totals", async () => {
    const preview = await service.previewBilling({
      period: "2026-11",
      contractIds: ["1", "2", "3"],
    });
    expect(preview.eligible).toEqual(["1"]);
    expect(preview.skipped).toEqual([
      { id: "2", reason: "billed" },
      { id: "3", reason: "missingReadings" },
    ]);
    expect(preview.totals.total).toEqual({ USD: "12000" });
    expect(preview.totals.due).toEqual({ USD: "12000" });
  });

  it("treats contracts outside the caller's properties as absent", async () => {
    await expect(
      service.previewBilling({
        period: "2026-11",
        contractIds: ["1", "other"],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      service.listBillableContracts({
        period: "2026-11",
        propertyId: "property-b",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    state.scope = null;
    await expect(
      service.getBillingSummary({ period: "2026-11" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("reports generation outcomes and counts", async () => {
    generator.generateInvoiceBatch.mockResolvedValue([
      {
        contractId: "1",
        outcome: "generated",
        propertyId: "property-a",
        invoice: { id: "i1", number: "INV-1", totalMinor: 12000n },
      },
      { contractId: "2", outcome: "alreadyBilled" },
      { contractId: "3", outcome: "missingReadings" },
    ]);
    const result = await service.generateBilling({
      period: "2026-11",
      contracts: ["1", "2", "3"].map((id) => ({
        id,
        expectedTotalMinor: "12000",
      })),
    });
    expect(result.batchId).toBe("batch");
    expect(result.counts).toMatchObject({
      generated: 1,
      alreadyBilled: 1,
      missingReadings: 1,
      failed: 0,
    });
    expect(result.results[0].invoice).toEqual({
      id: "i1",
      number: "INV-1",
      totalMinor: "12000",
      currency: "USD",
    });
    expect(logActivity).toHaveBeenCalledExactlyOnceWith(tx, {
      actorId: "manager-a",
      action: "billing.generate",
      propertyId: "property-a",
      recordId: "batch",
      messageValues: { count: 1, invoiceIds: ["i1"] },
    });
    const [client, request, rows] =
      generator.generateInvoiceBatch.mock.calls[0];
    expect(client).toBe(tx);
    expect(request.propertyIds).toEqual(["property-a"]);
    expect(rows[0].expectedTotalMinor).toBe(12000n);
  });

  it("serves sample data in demo mode without writing", async () => {
    state.demo = true;
    const list = await service.listBillableContracts({ period: "2026-11" });
    expect(list.sample).toBe(true);
    expect(list.contracts).toHaveLength(13);
    expect(list.contracts[0].totalMinor).toBe("16850");
    const first = list.contracts[0];
    const result = await service.generateBilling({
      period: "2026-11",
      contracts: [{ id: first.id, expectedTotalMinor: first.totalMinor }],
    });
    expect(result.batchId).toBeUndefined();
    expect(result).toMatchObject({ sample: true, counts: { generated: 1 } });
    expect(generator.generateInvoiceBatch).not.toHaveBeenCalled();
    await expect(
      service.updateAutomation({ enabled: true, day: 1, time: "08:00" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("schedules the next automatic run in Phnom Penh time", () => {
    const now = new Date("2026-11-19T03:00:00Z");
    expect(
      service.nextRun({ enabled: false, day: 1, time: "08:00" }, now),
    ).toBeNull();
    expect(service.nextRun({ enabled: true, day: 1, time: "08:00" }, now)).toBe(
      "2026-12-01T01:00:00.000Z",
    );
    expect(
      service.nextRun({ enabled: true, day: 25, time: "08:00" }, now),
    ).toBe("2026-11-25T01:00:00.000Z");
  });
});
