import { test, expect } from "vitest";
import { propertyInput, propertyBilling } from "../fixtures/property";
import {
  settingsFields,
  lists,
  displayOption,
  settingsValues,
  validateSettings,
} from "@/shared/schemas/property-settings";
import {
  propertyWorkbook,
  readPropertyWorkbook,
} from "@/backend/modules/properties/property.workbook";

const original = propertyInput({
  code: "SR-01",
  nameKm: "អគារ",
  managerEmail: "manager@example.test",
  amenities: ["wifi", "parking"],
  billing: propertyBilling({
    accountNumber: "000134",
    electricityRate: "0.1234",
  }),
});
test("44 keys and 15 required fields, nested flags and exact text", async () => {
  expect(settingsFields).toHaveLength(44);
  expect(settingsFields.filter((f) => f.required)).toHaveLength(15);
  const book = await propertyWorkbook(original);
  const sheet = book.getWorksheet("Lists")!;
  for (const [i, [key, choices]] of Object.entries(lists).entries()) {
    expect(sheet.getColumn(i + 1).values.slice(1)).toEqual([
      key,
      ...choices.map(displayOption),
    ]);
  }
  const result = await readPropertyWorkbook(await book.xlsx.writeBuffer());
  expect(result.errors).toEqual([]);
  expect(result.data).toEqual({ ...original, amenities: ["parking", "wifi"] });
});
test("workbooks made before the manager email still import", async () => {
  const book = await propertyWorkbook(original);
  const mapping = book.getWorksheet("Mapping")!;
  mapping.eachRow((row) => {
    if (["nameKm", "managerEmail"].includes(row.getCell(1).text))
      row.values = [];
  });
  const result = await readPropertyWorkbook(await book.xlsx.writeBuffer());
  expect(result.errors).toEqual([]);
  expect(result.values).not.toHaveProperty("managerEmail");
  expect(result.data?.managerEmail).toBeUndefined();
});
test("reject formulas, numeric identifiers and duplicate references", async () => {
  const book = await propertyWorkbook(original);
  const mapping = book.getWorksheet("Mapping")!;
  const sheet = book.getWorksheet("Property")!;
  mapping.eachRow((row) => {
    const key = row.getCell(1).text;
    if (key === "ownerPhone")
      sheet.getCell(row.getCell(2).text).value = 12345678;
    if (key === "name")
      sheet.getCell(row.getCell(2).text).value = { formula: "1+1", result: 2 };
    if (key === "managerPhone")
      row.getCell(2).value = mapping.getCell("B2").value;
  });
  const result = await readPropertyWorkbook(await book.xlsx.writeBuffer());
  expect(result.data).toBeUndefined();
  expect(result.errors.map((e) => e.key)).toEqual(
    expect.arrayContaining(["ownerPhone", "managerPhone", "name"]),
  );
});
test("read relocated mapping references and collect errors", async () => {
  const book = await propertyWorkbook(original);
  const mapping = book.getWorksheet("Mapping")!;
  const sheet = book.getWorksheet("Property")!;
  for (const [key, ref, value] of [
    ["floors", "Z10", "101"],
    ["billing.dueDay", "Z11", "32"],
    ["billing.waterRate", "Z12", "0.12345"],
    ["petsAllowed", "Z13", "maybe"],
    ["name", "Z14", ""],
  ]) {
    mapping.eachRow((row) => {
      if (row.getCell(1).value === key) row.getCell(2).value = ref;
    });
    sheet.getCell(ref).value = value;
  }
  const result = await readPropertyWorkbook(await book.xlsx.writeBuffer());
  expect(result.errors.map((e) => e.cell).sort()).toEqual([
    "Z10",
    "Z11",
    "Z12",
    "Z13",
    "Z14",
  ]);
  expect(result.data).toBeUndefined();
});
test("updates preserve unrelated terms and check nonnegative rates and time", () => {
  const profile = propertyInput({
    ...original,
    nameKm: "អគារ",
    description: "keep",
    billing: propertyBilling({ paymentNote: "keep" }),
  });
  const v = settingsValues(profile);
  // An older workbook lacks these fields, so the saved values are kept.
  const older = { ...v };
  delete older.nameKm;
  delete older.managerEmail;
  expect(validateSettings(older, profile).data?.managerEmail).toBe(
    "manager@example.test",
  );
  expect(validateSettings(older, profile).data?.nameKm).toBe("អគារ");
  expect(validateSettings({ ...v, nameKm: "" }, profile).data?.nameKm).toBe("");
  expect(validateSettings(v, profile).data).toEqual({
    ...profile,
    amenities: ["parking", "wifi"],
  });
  expect(
    validateSettings({ ...v, curfew: "24:00", "billing.waterRate": "-1" })
      .errors.map((e) => e.key)
      .sort(),
  ).toEqual(["billing.waterRate", "curfew"]);
});
