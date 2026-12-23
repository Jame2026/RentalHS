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
