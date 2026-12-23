import { expect, it } from "vitest";
import {
  stockCatalog,
  assetCatalog,
  stockFields,
  assetFields,
} from "@/shared/schemas/inventory-forms";
import en from "../../messages/en/inventory.json";
import km from "../../messages/km/inventory.json";

it("keeps required inventory fields visible and separates stock and asset choices", () => {
  const draft = (hidden: string[]) => ({
    version: 0,
    forms: [{ ...stockCatalog.initial.forms[0], hidden }],
  });
  expect(
    stockCatalog.schema.safeParse(draft(["brand", "opening"])).success,
  ).toBe(true);
  expect(stockCatalog.schema.safeParse(draft(["unit"])).success).toBe(false);
  expect(assetCatalog.schema.safeParse(draft(["opening"])).success).toBe(false);
  expect(assetCatalog.schema.safeParse(draft(["serialNumber"])).success).toBe(
    true,
  );
  expect(assetCatalog.schema.safeParse(draft(["condition"])).success).toBe(
    false,
  );
  for (const { labelKey } of [...stockFields, ...assetFields]) {
    expect(en).toHaveProperty(labelKey);
    expect(km).toHaveProperty(labelKey);
  }
});
