import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../errors/app-error";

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
vi.mock("../../database/prisma", () => ({ prisma: {} }));
vi.mock("../../guards/require-auth", () => ({
  requireAuth: vi.fn(async () => ({ userId: "manager-a" })),
}));
vi.mock("./tenant-ledger.policy", () => ({
  ledgerCapabilities: vi.fn(async () => ({ recordPayment: true, notes: true })),
  requireLedgerScope: vi.fn(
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

const repository = vi.hoisted(() => ({
  findTenant: vi.fn(),
  ledgerCurrencies: vi.fn(),
  ledgerTotals: vi.fn(),
  ledgerPage: vi.fn(),
  outstandingInvoices: vi.fn(),
  recordPayment: vi.fn(),
}));
vi.mock("./tenant-ledger.repository", async (original) => ({
  ...(await original<object>()),
  ...repository,
}));

const { getLedgerPage, getLedgerSummary, recordTenantPayment } =
  await import("./tenant-ledger.service");

const tenant = {
  id: "tenant-1",
  code: "TN-2026-ANT1",
  name: "Tenant",
  property: "A",
  room: "A-101",
  contract: "RC-2026-0001",
  status: "active",
};
const record = (id: string, debit: bigint, credit: bigint) => ({
  id,
  type: debit ? "rent" : "payment",
  transactionDate: new Date("2026-12-01T00:00:00Z"),
  postingSequence: 1n,
  createdAt: new Date("2026-12-01T02:00:00Z"),
  description: "rent",
  details: null,
  reference: "INV-1",
  currency: "USD",
  debitMinor: debit,
  creditMinor: credit,
  invoiceId: "inv",
  paymentId: null,
  depositId: null,
  reversalOfId: null,
  reversedBy: null,
});

beforeEach(() => {
  state.demo = false;
  state.scope = ["property-a"];
  vi.clearAllMocks();
  repository.findTenant.mockResolvedValue(tenant);
  repository.ledgerCurrencies.mockResolvedValue(["USD"]);
  repository.outstandingInvoices.mockResolvedValue([]);
});

describe("tenant ledger service", () => {
  it("starts a later page from the opening and carried balance", async () => {
    repository.ledgerTotals.mockResolvedValue({
      opening: 1000n,
      debit: 0n,
      credit: 0n,
      count: 30,
      depositHeld: 0n,
    });
    repository.ledgerPage.mockResolvedValue({
      rows: [record("e26", 500n, 0n), record("e27", 0n, 2000n)],
      carried: 4000n,
    });
    const page = await getLedgerPage("tenant-1", { page: 2, limit: 25 });
    expect(repository.ledgerPage).toHaveBeenCalledWith(
      {},
      { tenantId: "tenant-1", propertyIds: ["property-a"] },
      "USD",
      {},
      2,
      25,
    );
    expect(page.rows.map((row) => row.balanceMinor)).toEqual(["5500", "3500"]);
    expect(page.total).toBe(30);
  });

  it("returns totals with status and keeps the deposit apart", async () => {
    repository.ledgerTotals.mockResolvedValue({
      opening: -500n,
      debit: 16850n,
      credit: 10000n,
      count: 4,
      depositHeld: 12000n,
    });
    const summary = await getLedgerSummary("tenant-1", { from: "2026-12-01" });
    expect(summary.totals).toMatchObject({
      openingMinor: "-500",
      endingMinor: "6350",
      status: "outstanding",
      depositHeldMinor: "12000",
    });
  });

  it("hides tenants outside the caller's properties", async () => {
    repository.findTenant.mockResolvedValue(null);
    await expect(getLedgerSummary("tenant-b", {})).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("denies callers without ledger access anywhere", async () => {
    state.scope = null;
    await expect(getLedgerSummary("tenant-1", {})).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      getLedgerSummary("tenant-1", { propertyId: "property-b" }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it("serves the reference ledger in demo mode without the database", async () => {
    state.demo = true;
    const summary = await getLedgerSummary("any", {});
    expect(summary.currencies).toEqual(["USD", "KHR"]);
    expect(summary.totals).toMatchObject({
      debitMinor: "28850",
      creditMinor: "28850",
      endingMinor: "0",
      status: "settled",
      depositHeldMinor: "12000",
    });
    const second = await getLedgerPage("any", { page: 2, limit: 10 });
    expect(second.rows).toHaveLength(0);
    const filtered = await getLedgerSummary("any", { from: "2026-12-02" });
    expect(filtered.totals).toMatchObject({
      openingMinor: "4850",
      creditMinor: "4850",
      endingMinor: "0",
      count: 1,
    });
    expect(repository.findTenant).not.toHaveBeenCalled();
  });

  it("does not record payments for tenants outside the scope", async () => {
    repository.recordPayment.mockResolvedValue(null);
    await expect(
      recordTenantPayment({
        tenantId: "tenant-b",
        amount: "10",
        currency: "USD",
        method: "cash",
        date: "2026-12-05",
        requestKey: "6f1c1d1e-2a3b-4c5d-8e9f-001122334455",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
