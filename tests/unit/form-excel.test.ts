import { expect, test } from "vitest";
import { Workbook } from "exceljs";
import {
  importWorkbook,
  exportWorkbook,
  type FormDataSource,
} from "@/frontend/features/properties/excel/workbook";
import { propertyInput } from "../fixtures/property";
import { loadMessages } from "@/i18n/messages";

const t = (key: string) => key;
const property: FormDataSource = {
  sheet: "Property",
  canBill: true,
  values: propertyInput({
    amenities: ["parking", "wifi"],
    petsAllowed: true,
    ownerPhone: "012 345 678",
    houseRules: "=Keep as text",
    name: "ផ្ទះជួល A",
  }),
};
const room: FormDataSource = {
  sheet: "Room",
  options: {
    properties: [
      {
        id: "one",
        name: "ផ្ទះជួល A",
        currency: "USD",
        depositMonths: "1.5",
        floors: [0, 1],
        electricityRateOverride: "0",
        waterRateOverride: "0",
        trashFeeOverride: "0",
        wifiFeeOverride: "0",
      },
    ],
    types: [{ id: "type1", name: "Standard" }],
  },
  values: {
    propertyId: "one",
    roomTypeId: "type1",
    unit: "001",
    floor: "0",
    capacity: "2",
    currency: "USD",
    status: "maintenance",
    rent: "125.50",
    defaultDeposit: "0",
    electricityMeter: "0008",
    lastElectricReading: "0",
    waterMeter: "",
    notes: "test",
    tenant: "",
    hasKitchen: true,
    waterRateOverride: "0",
    galleryImages: "https://example.org/1.jpg\nhttps://example.org/2.jpg",
  },
};

test("template is bilingual and covers both forms without private data", async () => {
  for (const locale of ["en", "km"] as const) {
    const messages = await loadMessages(locale);
    const output = await exportWorkbook((key) => {
      expect(messages[key], key).toBeTruthy();
      return messages[key];
    });
    const book = new Workbook();
    await book.xlsx.load(output);
    expect(book.worksheets.map((s) => s.name)).toEqual(["Property", "Room"]);
    expect(book.worksheets[0].getCell("B5").value).toBe("");
    expect(book.worksheets[1].getCell("B8").dataValidation.type).toBe("list");
  }
});
test("property round trip preserves contacts, amenities and billing permissions", async () => {
  const bytes = await exportWorkbook(t, property);
  expect(await importWorkbook(bytes, property)).toEqual({
    sheet: "Property",
    values: property.values,
  });
  const restricted = { ...property, canBill: false };
  expect(await importWorkbook(bytes, restricted)).toMatchObject({
    values: { billing: null },
  });
  const book = new Workbook();
  await book.xlsx.load(await exportWorkbook(t, restricted));
  expect(JSON.stringify(book.worksheets[0].getSheetValues())).not.toContain(
    "billing.",
  );
  await expect(importWorkbook(bytes, room)).rejects.toThrow("excelInvalid");
});
test("room round trip validates property scope and preserves identifiers and zero", async () => {
  const bytes = await exportWorkbook(t, room);
  expect(await importWorkbook(bytes, room)).toMatchObject({
    manual: true,
    values: room.values,
  });
  await expect(
    importWorkbook(bytes, {
      ...room,
      options: { ...room.options, properties: [] },
    }),
  ).rejects.toThrow("excelPropertyMissing");
  const book = new Workbook();
  await book.xlsx.load(bytes);
  const ws = book.worksheets[0];
  ws.getCell("B12").value = "";
  expect(
    await importWorkbook(await book.xlsx.writeBuffer(), room),
  ).toMatchObject({ manual: false, values: { defaultDeposit: "188.25" } });
  ws.getCell("B7").value = 5;
  await expect(
    importWorkbook(await book.xlsx.writeBuffer(), room),
  ).rejects.toThrow("roomFloor");
  ws.getCell("B7").value = { formula: "1+1", result: 2 };
  await expect(
    importWorkbook(await book.xlsx.writeBuffer(), room),
  ).rejects.toThrow("excelInvalid");
});
