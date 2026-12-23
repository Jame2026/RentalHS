import { expect, it } from "vitest";
import {
  choiceSchema,
  updateChoices,
} from "@/shared/schemas/inventory-choices";

it("validates and normalizes property dropdowns", () => {
  expect(
    choiceSchema.parse({ version: 0, locations: [" A ", "B"] }).locations,
  ).toEqual(["A", "B"]);
  for (const invalid of [
    { locations: ["A", " a"] },
    { suppliers: [" "] },
    { units: ["x".repeat(21)] },
    { currency: ["USD"] },
    { units: [] },
  ]) {
    expect(choiceSchema.safeParse({ version: 0, ...invalid }).success).toBe(
      false,
    );
  }
});
it("edits one list without overwriting others or accepting stale changes", () => {
  const current = { version: 2, locations: ["A"], brands: ["B"] };
  expect(
    updateChoices(current, { version: 2, field: "locations", values: ["C"] }),
  ).toEqual({ version: 3, locations: ["C"], brands: ["B"] });
  expect(
    updateChoices(current, { version: 1, field: "locations", values: [] }),
  ).toBeNull();
});

it("keeps asset categories separate from stock and requires one valid option", () => {
  const current = { version: 0, categories: ["Tools"] };
  const change = {
    version: 0,
    field: "assetCategories" as const,
    values: ["APPLIANCE", "Solar panels"],
  };
  expect(updateChoices(current, change)).toEqual({
    ...current,
    version: 1,
    assetCategories: change.values,
  });
  for (const values of [[], [" "], ["Lift", "lift"], ["x".repeat(81)]]) {
    expect(updateChoices(current, { ...change, values })).toBeNull();
  }
});

it("allows only known asset values with an active default", () => {
  for (const [field, options] of [
    ["trackingModes", ["BULK", "INDIVIDUAL"]],
    ["conditions", ["GOOD", "LOST"]],
    ["trackingStatuses", ["IN_STORAGE", "DISPOSED"]],
  ] as const) {
    const change = { field, version: 0, values: [...options] };
    expect(updateChoices({ version: 0 }, change)).toEqual({
      version: 1,
      [field]: options,
    });
    for (const values of [[], ["UNKNOWN"], [options[0], options[0]]]) {
      expect(updateChoices({ version: 0 }, { ...change, values })).toBeNull();
    }
    if (field !== "trackingModes")
      expect(
        updateChoices(
          { version: 0 },
          { ...change, values: [...options].reverse() },
        ),
      ).toBeNull();
  }
});
