import { describe, expect, it } from "vitest";
import {
  calculateContract,
  convert,
  divideRounded,
  multiplyToMinor,
  occupiedDays,
  penaltyFor,
  toMinor,
} from "./billing.calculator";
import type { CalculationContext, ContractInput } from "./billing.types";

const meter = (
  previous: string | null,
  current: string | null,
  serial = "M",
) => ({
  meterId: serial,
  serial,
  previous,
  current,
});

// The Cambodian reference case from the billing specification.
function fixture(overrides: Partial<ContractInput> = {}): ContractInput {
  return {
    id: "c1",
    reference: "RC-2026-0001",
    tenantId: "t1",
    tenant: "សុខ ដារ៉ា",
    propertyId: "p1",
    property: "Property A",
    floor: "Floor 1",
    roomId: "r1",
    room: "A-101",
    currency: "USD",
    rent: "120.00",
    startDate: "2026-01-01",
    endDate: null,
    fees: [{ description: "Internet", amountMinor: 500n, currency: "USD" }],
    charges: [],
    electricity: {
      meters: [meter("1200", "1350")],
      rate: { unitPrice: "1000", currency: "KHR" },
    },
    water: {
      meters: [meter("100", "112")],
      rate: { unitPrice: "2000", currency: "KHR" },
    },
    invoice: null,
    ...overrides,
  };
}

const context: CalculationContext = {
  period: "2026-11",
  exchangeRate: { rate: "4000", date: "2026-11-01" },
  policy: { proration: "full", applyAdvance: false, dueDays: 7 },
};

describe("billing calculator", () => {
  it("matches the Cambodian reference invoice", () => {
    const result = calculateContract(fixture(), context);
    expect(result.status).toBe("unbilled");
    expect(result.issues).toEqual([]);
    expect(result.rentMinor).toBe(12000n);
    expect(result.feesMinor).toBe(500n);
    expect(result.electricity).toEqual({
      usage: "150",
      unit: "kWh",
      sourceMinor: 150000n,
      sourceCurrency: "KHR",
      amountMinor: 3750n,
    });
    expect(result.water).toEqual({
      usage: "12",
      unit: "m3",
      sourceMinor: 24000n,
      sourceCurrency: "KHR",
      amountMinor: 600n,
    });
    expect(result.totalMinor).toBe(16850n);
    expect(convert(result.totalMinor, "USD", "KHR", "4000")).toBe(674000n);
    expect(result.lines.map((line) => line.kind)).toEqual([
      "rent",
      "fee",
      "electricity",
      "water",
    ]);
  });

  it("converts decimal strings to minor units without floating point", () => {
    expect(toMinor("0.1", "USD") + toMinor("0.2", "USD")).toBe(30n);
    expect(toMinor("120", "USD")).toBe(12000n);
    expect(toMinor("400000.00", "KHR")).toBe(400000n);
    expect(toMinor("19.995", "USD")).toBe(2000n);
    expect(multiplyToMinor("12.25", "2000", "KHR")).toBe(24500n);
    expect(multiplyToMinor("0.333", "0.15", "USD")).toBe(5n);
  });

  it("rounds half up per line", () => {
    expect(divideRounded(5n, 10n)).toBe(1n);
    expect(divideRounded(4n, 10n)).toBe(0n);
    expect(divideRounded(-5n, 10n)).toBe(-1n);
    // 20 riel at 4,000 = 0.5 cent, 2 riel = 0.05 cent.
    expect(convert(20n, "KHR", "USD", "4000")).toBe(1n);
    expect(convert(2n, "KHR", "USD", "4000")).toBe(0n);
    expect(convert(1001n, "KHR", "USD", "4100")).toBe(24n);
    expect(convert(1n, "USD", "KHR", "4100.5")).toBe(41n);
    expect(convert(100n, "USD", "USD", null)).toBe(100n);
    expect(convert(100n, "USD", "KHR", null)).toBeNull();
  });

  it("adds approved charges and subtracts discounts", () => {
    const result = calculateContract(
      fixture({
        charges: [
          {
            id: "x1",
            kind: "charge",
            description: "Repair",
            amountMinor: 1000n,
            currency: "USD",
          },
          {
            id: "x2",
            kind: "discount",
            description: "Promo",
            amountMinor: 20000n,
            currency: "KHR",
          },
        ],
      }),
      context,
    );
    expect(result.chargesMinor).toBe(1000n);
    expect(result.discountsMinor).toBe(500n);
    expect(result.totalMinor).toBe(16850n + 1000n - 500n);
    expect(result.lines.find((l) => l.kind === "discount")?.amountMinor).toBe(
      -500n,
    );
  });

  it("flags missing readings instead of billing a partial amount", () => {
    const result = calculateContract(
      fixture({
        water: {
          meters: [meter("100", null)],
          rate: { unitPrice: "2000", currency: "KHR" },
        },
      }),
      context,
    );
    expect(result.status).toBe("missingReadings");
    expect(result.issues).toContain("missingReading");
  });

  it("rejects unexplained negative consumption", () => {
    const result = calculateContract(
      fixture({
        electricity: {
          meters: [meter("1350", "1200")],
          rate: { unitPrice: "1000", currency: "KHR" },
        },
      }),
      context,
    );
    expect(result.status).toBe("incomplete");
    expect(result.issues).toContain("negativeConsumption");
  });

  it("adds usage across a replaced meter", () => {
    const result = calculateContract(
      fixture({
        electricity: {
          meters: [meter("1300", "1350", "OLD"), meter("0", "100", "NEW")],
          rate: { unitPrice: "1000", currency: "KHR" },
        },
      }),
      context,
    );
    expect(result.electricity?.usage).toBe("150");
    expect(result.status).toBe("unbilled");
  });

  it("requires a utility rate and an exchange rate", () => {
    const noRate = calculateContract(
      fixture({ water: { meters: [meter("1", "2")], rate: null } }),
      context,
    );
    expect(noRate.issues).toEqual(["missingRate"]);
    const noExchange = calculateContract(fixture(), {
      ...context,
      exchangeRate: null,
    });
    expect(noExchange.status).toBe("incomplete");
    expect(noExchange.issues).toEqual(["missingExchangeRate"]);
  });

  it("bills rooms without meters for rent and fees only", () => {
    const result = calculateContract(
      fixture({
        electricity: { meters: [], rate: null },
        water: { meters: [], rate: null },
      }),
      { ...context, exchangeRate: null },
    );
    expect(result.status).toBe("unbilled");
    expect(result.electricity).toBeNull();
    expect(result.totalMinor).toBe(12500n);
  });

  it("prorates the first month only under the daily policy", () => {
    expect(occupiedDays("2026-11", "2026-11-16", null)).toBe(15);
    expect(occupiedDays("2026-02", "2026-01-01", "2026-02-10")).toBe(10);
    const late = fixture({ startDate: "2026-11-16" });
    expect(calculateContract(late, context).rentMinor).toBe(12000n);
    const daily = {
      ...context,
      policy: { ...context.policy, proration: "daily" as const },
    };
    expect(calculateContract(late, daily).rentMinor).toBe(6000n);
    expect(calculateContract(fixture(), daily).rentMinor).toBe(12000n);
  });

  it("marks billed contracts and contracts without a tenant", () => {
    expect(
      calculateContract(
        fixture({ invoice: { id: "i", number: "INV" } }),
        context,
      ).status,
    ).toBe("billed");
    expect(calculateContract(fixture({ tenant: "" }), context).issues).toEqual([
      "noTenant",
    ]);
  });

  it("calculates penalties after the grace period with a cap", () => {
    const fixed = { method: "fixed" as const, amount: 500, graceDays: 5 };
    expect(penaltyFor(fixed, 10000n, 5)).toBe(0n);
    expect(penaltyFor(fixed, 10000n, 6)).toBe(500n);
    expect(penaltyFor(fixed, 0n, 30)).toBe(0n);
    expect(
      penaltyFor({ method: "percent", amount: 250, graceDays: 0 }, 16850n, 1),
    ).toBe(421n);
    const daily = {
      method: "daily" as const,
      amount: 100,
      graceDays: 3,
      maxMinor: 1000,
    };
    expect(penaltyFor(daily, 5000n, 8)).toBe(500n);
    expect(penaltyFor(daily, 5000n, 40)).toBe(1000n);
  });
});
