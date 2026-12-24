import { expect, test } from "vitest";
import { Workbook } from "exceljs";
import {
  importWorkbook,
  exportWorkbook,
  exportPropertyForms,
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
    managerEmail: "manager@example.test",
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
    expect(book.worksheets.map((s) => s.name)).toEqual([
      "Form",
      "Import",
      "Room Form",
      "Room Import",
      "Lists",
    ]);
    const formSheet = book.getWorksheet("Form")!;
    expect(formSheet.pageSetup.orientation).toBe("landscape");
    expect(formSheet.pageSetup.fitToWidth).toBe(1);
    const sheet = book.getWorksheet("Import")!;
    expect(sheet.getCell("A3").value).toBe("name");
    expect(sheet.getCell("A4").value).toBe("");
    expect(sheet.getCell("B3").value).toBe("type");
    expect(sheet.getCell("B4").dataValidation.type).toBe("list");
    expect(String(sheet.getCell("B4").dataValidation.formulae?.[0])).toMatch(
      /^Lists!\$[A-Z]+\$2:\$[A-Z]+\$\d+$/,
    );
    expect(sheet.getColumn("A").width).toBeGreaterThanOrEqual(24);
    const required: number[] = [];
    sheet.getRow(2).eachCell((cell, colNumber) => {
      if (cell.text.endsWith(" *")) required.push(colNumber);
    });
    expect(required).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    const roomForm = book.getWorksheet("Room Form")!;
    expect(roomForm.pageSetup.orientation).toBe("landscape");
    expect(roomForm.pageSetup.fitToWidth).toBe(1);
    const roomImport = book.getWorksheet("Room Import")!;
    expect(roomImport.getCell("A3").value).toBe("propertyId");
    expect(roomImport.getCell("B3").value).toBe("unit");
    expect(roomImport.getCell("D4").dataValidation.type).toBe("list");
    expect(
      String(roomImport.getCell("D4").dataValidation.formulae?.[0]),
    ).toMatch(/^Lists!\$[A-Z]+\$2:\$[A-Z]+\$\d+$/);
  }
});
test("forms exported before the manager email still import", async () => {
  const book = new Workbook();
  await book.xlsx.load(await exportWorkbook(t, property));
  const sheet = book.getWorksheet("Import")!;
  let removed = 0;
  sheet.getRow(3).eachCell((cell) => {
    if (cell.value !== "managerEmail") return;
    cell.value = null;
    removed++;
  });
  expect(removed).toBe(1);
  const bytes = (await book.xlsx.writeBuffer()) as ArrayBuffer;
  const result = await importWorkbook(bytes, property);
  expect(result.values).toMatchObject({ managerEmail: "" });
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
  expect(book.worksheets.map((s) => s.name)).toEqual([
    "Room Form",
    "Room Import",
    "Lists",
  ]);
  const ws = book.getWorksheet("Room Import")!;
  const colOf = (key: string) => {
    let found = 0;
    ws.getRow(3).eachCell((cell, col) => {
      if (cell.value === key) found = col;
    });
    return found;
  };
  ws.getRow(4).getCell(colOf("defaultDeposit")).value = "";
  expect(
    await importWorkbook(await book.xlsx.writeBuffer(), room),
  ).toMatchObject({ manual: false, values: { defaultDeposit: "188.25" } });
  ws.getRow(4).getCell(colOf("floor")).value = 5;
  await expect(
    importWorkbook(await book.xlsx.writeBuffer(), room),
  ).rejects.toThrow("roomFloor");
  ws.getRow(4).getCell(colOf("floor")).value = { formula: "1+1", result: 2 };
  await expect(
    importWorkbook(await book.xlsx.writeBuffer(), room),
  ).rejects.toThrow("excelInvalid");
});
test("exportPropertyForms exports full form data for every record and respects billing scope", async () => {
  const first: Extract<FormDataSource, { sheet: "Property" }> = {
    sheet: "Property",
    canBill: true,
    values: propertyInput({
      code: "A001",
      name: "Jame Rent",
      ownerPhone: "012 345 678",
      amenities: ["parking", "wifi"],
      petsAllowed: true,
    }),
  };
  const second: Extract<FormDataSource, { sheet: "Property" }> = {
    sheet: "Property",
    canBill: false,
    values: propertyInput({
      code: "PROP/001",
      name: "Rental House",
      ownerPhone: "",
      billing: null,
    }),
  };
  const bytes = await exportPropertyForms(
    t,
    {
      archived: false,
      canCreate: true,
      sample: false,
      rows: [
        {
          id: "1",
          code: "A001",
          name: "Jame Rent",
          canEdit: true,
          canArchive: true,
          type: "room_rental",
          status: "active",
          address: "731 Main Street",
          rooms: 0,
          occupied: 0,
          reserved: 0,
          available: 0,
          maintenance: 0,
          occupancy: 0,
          archived: false,
        },
        {
          id: "2",
          code: "PROP/001",
          name: "Rental House",
          canEdit: false,
          canArchive: false,
          type: "room_rental",
          status: "active",
          address: "Phnom Penh",
          rooms: 1,
          occupied: 0,
          reserved: 0,
          available: 1,
          maintenance: 0,
          occupancy: 0,
          archived: false,
        },
      ],
    },
    [first, second],
  );
  const book = new Workbook();
  await book.xlsx.load(bytes);
  expect(book.worksheets.map((s) => s.name)).toEqual([
    "Properties",
    "Import",
    "Form - A001",
    "Form - PROP 001",
    "Lists",
  ]);
  const importWs = book.getWorksheet("Import")!;
  expect(importWs.getCell("A4").value).toBe("Jame Rent");
  expect(importWs.getCell("A5").value).toBe("Rental House");
  const keys = new Map<string, number>();
  importWs.getRow(3).eachCell((cell, col) => {
    if (typeof cell.value === "string") keys.set(cell.value, col);
  });
  expect(importWs.getRow(4).getCell(keys.get("ownerPhone")!).value).toBe(
    "012 345 678",
  );
  expect(
    importWs.getRow(4).getCell(keys.get("billing.electricityRate")!).value,
  ).toBe(first.values.billing!.electricityRate);
  expect(
    importWs.getRow(5).getCell(keys.get("billing.electricityRate")!).value,
  ).toBe("");
  const formA = book.getWorksheet("Form - A001")!;
  expect(formA.getCell("D1").value).toBe("A001");
  expect(formA.getCell("B5").value).toBe("Jame Rent");
  const formB = book.getWorksheet("Form - PROP 001")!;
  expect(formB.getCell("D1").value).toBe("PROP/001");
  expect(JSON.stringify(formB.getSheetValues())).not.toContain("billing.");
});
test("khmer export translates Lists dropdowns and round trips back to schema values", async () => {
  const messages = await loadMessages("km");
  const tk = (key: string) => messages[key] ?? key;
  const bytes = await exportWorkbook(tk, property);
  const book = new Workbook();
  await book.xlsx.load(bytes);
  const lists = book.getWorksheet("Lists")!;
  expect(lists.getCell("A2").value).toBe(messages.propType_room_rental);
  expect(lists.getCell("A2").font?.name).toBe("Hanuman");
  expect(lists.getCell("B2").value).toBe(messages.propStatus_active);
  expect(lists.getCell("D2").value).toBe(messages.propWaterBasis_metered);
  expect(lists.getCell("E2").value).toBe(messages.propLateFee_none);
  expect(lists.getCell("F2").value).toBe(messages.roomYes);
  expect(lists.getCell("F3").value).toBe(messages.roomNo);
  const imported = await importWorkbook(bytes, property, tk);
  expect(imported).toEqual({
    sheet: "Property",
    values: property.values,
  });
});
