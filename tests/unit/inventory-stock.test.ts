import { describe, expect, it } from "vitest";
import {
  adjustmentSchema,
  inventoryItemSchema,
  purchaseSchema,
  reversalSchema,
  usageSchema,
} from "../../src/shared/schemas/inventory.schema";
import {
  averageToUnit,
  compareQuantity,
  costAtAverage,
  formatStock,
  minorToDecimal,
  plainQuantity,
  purchaseTotal,
  roundedAverage,
  subtractQuantity,
  typedTotal,
  unitFromTotal,
} from "../../src/shared/utils/stock";

describe("stock arithmetic", () => {
  it("calculates purchase total in minor units without floats", () => {
    expect(purchaseTotal("3", "10.50", "USD")).toBe(3150n);
    expect(purchaseTotal("2.5", "4000", "KHR")).toBe(10000n);
    expect(purchaseTotal("3", "0.3333", "USD")).toBe(100n);
  });

  it("derives unit cost from total and rejects KHR decimals", () => {
    expect(typedTotal("12.50", "USD")).toBe(1250n);
    expect(typedTotal("12.505", "USD")).toBeNull();
    expect(typedTotal("5000", "KHR")).toBe(5000n);
    expect(typedTotal("5000.5", "KHR")).toBeNull();
    expect(unitFromTotal("4", 1000n, "USD")).toBe("2.5");
    expect(minorToDecimal(1250n, "USD")).toBe("12.5");
    expect(minorToDecimal(5000n, "KHR")).toBe("5000");
  });

  it("computes moving average and takes full value when stock reaches 0", () => {
    // 10 @ $1.00 = $10.00, then 10 @ $2.00 = $20.00 -> 20 @ $1.50 = $30.00
    const avgMinor = "150"; // 150.00000000 cents per unit
    const stock = { quantity: "20", averageMinor: avgMinor, valueMinor: 3000n };

    // Use 4 at current average -> 600 cents ($6.00)
    expect(costAtAverage("4", stock, true)).toBe(600n);
    expect(averageToUnit(avgMinor, "USD")).toBe("1.5");
    expect(roundedAverage("150.4")).toBe(150n);
    expect(roundedAverage("150.5")).toBe(151n);

    // Taking the entire remaining stock takes exact remaining valueMinor so value hits 0
    const oddStock = {
      quantity: "3",
      averageMinor: "33.33333333",
      valueMinor: 100n,
    };
    expect(costAtAverage("3", oddStock, true)).toBe(100n);
    expect(costAtAverage("5", oddStock, true)).toBe(100n);
  });

  it("compares, subtracts, and formats quantities accurately", () => {
    expect(plainQuantity("005.200")).toBe("5.2");
    expect(compareQuantity("2.5", "2.500")).toBe(0);
    expect(compareQuantity("2.499", "2.5")).toBe(-1);
    expect(compareQuantity("3", "2.5")).toBe(1);
    expect(subtractQuantity("10", "3.25")).toBe("6.75");
    expect(subtractQuantity("3", "5")).toBe("-2");
    expect(formatStock("1234.500")).toBe("1,234.5");
  });
});

describe("inventory schemas", () => {
  const key = "00000000-0000-4000-8000-000000000001";

  it("requires exactly one of categoryId or newCategory", () => {
    const base = {
      propertyId: "prop-1",
      name: "Bulb",
      unit: "pcs",
      currency: "USD" as const,
      lowStockLevel: "",
      notes: "",
    };
    expect(
      inventoryItemSchema.safeParse({
        ...base,
        categoryId: "",
        newCategory: "",
      }).success,
    ).toBe(false);
    expect(
      inventoryItemSchema.safeParse({
        ...base,
        categoryId: "cat-1",
        newCategory: "Lighting",
      }).success,
    ).toBe(false);
    expect(
      inventoryItemSchema.safeParse({
        ...base,
        categoryId: "",
        newCategory: "Lighting",
      }).success,
    ).toBe(true);
  });

  it("accepts Khmer digits and validates purchase, usage, adjustment, reversal", () => {
    expect(
      purchaseSchema.safeParse({
        requestKey: key,
        quantity: "៥",
        priceBy: "unit",
        unitCost: "2.5",
        totalCost: "",
        date: "2025-01-10",
        supplier: "",
        method: "cash",
        reference: "",
        notes: "",
      }).success,
    ).toBe(true);

    expect(
      purchaseSchema.safeParse({
        requestKey: key,
        quantity: "0",
        priceBy: "unit",
        unitCost: "2.5",
        totalCost: "",
        date: "2025-01-10",
        supplier: "",
        method: "cash",
        reference: "",
        notes: "",
      }).success,
    ).toBe(false);

    expect(
      usageSchema.safeParse({
        requestKey: key,
        roomId: "room-1",
        quantity: "2",
        date: "2025-01-10",
        purpose: "Replacement",
      }).success,
    ).toBe(true);

    expect(
      adjustmentSchema.safeParse({
        requestKey: key,
        counted: "3",
        expected: "5",
        reason: "damaged",
        notes: "",
      }).success,
    ).toBe(true);

    expect(
      reversalSchema.safeParse({ requestKey: key, reason: "" }).success,
    ).toBe(false);
    expect(
      reversalSchema.safeParse({ requestKey: key, reason: "Entered twice" })
        .success,
    ).toBe(true);
  });
});

it("requires a cost only for positive opening stock and accepts Khmer quantities", () => {
  const item = {
    propertyId: "p",
    name: "Charger",
    categoryId: "a",
    newCategory: "",
    unit: "Piece",
    currency: "USD",
    lowStockLevel: "",
    notes: "",
  };
  expect(inventoryItemSchema.parse(item).openingQuantity).toBe("0");
  expect(
    inventoryItemSchema.safeParse({ ...item, openingQuantity: "2" }).success,
  ).toBe(false);
  expect(
    inventoryItemSchema.safeParse({ ...item, openingUnitCost: "5" }).success,
  ).toBe(false);
  expect(
    inventoryItemSchema.parse({
      ...item,
      openingQuantity: "២",
      openingUnitCost: "1.25",
    }).openingQuantity,
  ).toBe("2");
});
