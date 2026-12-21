import { Workbook, type Cell, type Worksheet } from "exceljs";
import {
  propertySchema,
  type PropertyInput,
} from "@/shared/schemas/property.schema";
import { roomSchema, type RoomInput } from "@/shared/schemas/room.schema";
import type { RoomFormOptions } from "@/shared/types/property.types";
import { standardDeposit } from "@/shared/utils/deposit";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { localDate } from "@/shared/utils/date";
import { sections, isFlag, type Sheet, type Field } from "./fields";

type Translate = (key: string) => string;
export type FormDataSource =
  | { sheet: "Property"; canBill: boolean; values: PropertyInput }
  | { sheet: "Room"; options: RoomFormOptions; values: RoomInput };
export class ExcelError extends Error {}
const signature = "RHMS-1";
const fill = (argb: string) =>
  ({ type: "pattern", pattern: "solid", fgColor: { argb } }) as const;

function displayValue(field: Field, source?: FormDataSource) {
  const { key } = field;
  if (!source) return field.initial ?? "";
  const values = source.values;
  let value: unknown;
  if (source.sheet === "Room") {
    const { properties, types } = source.options;
    if (key === "propertyId")
      return (
        properties.find((p) => p.id === source.values.propertyId)?.name ?? ""
      );
    if (key === "roomTypeId")
      return types.find((p) => p.id === source.values.roomTypeId)?.name ?? "";
    value = source.values[key as keyof RoomInput];
  } else {
    const [group, name] = key.split(".");
    if (group === "amenities")
      value = source.values.amenities.some((k) => k === name);
    else if (group === "billing")
      value =
        source.values.billing?.[
          name as keyof NonNullable<PropertyInput["billing"]>
        ];
    else value = values[key as keyof typeof values];
  }
  return isFlag(field)
    ? value
      ? "Yes"
      : "No"
    : String(value ?? field.initial ?? "");
}

function addSheet(
  book: Workbook,
  sheet: Sheet,
  t: Translate,
  source?: FormDataSource,
) {
  const ws = book.addWorksheet(sheet, {
    views: [{ state: "frozen", ySplit: 3, showGridLines: false }],
    properties: {
      tabColor: { argb: sheet === "Room" ? "FF00796B" : "FF204563" },
    },
  });
  ws.columns = [
    { width: 37 },
    { width: 42 },
    { width: 56 },
    { width: 22, hidden: true },
  ];
  const band = (title: string, color: string, size: number, height: number) => {
    const row = ws.addRow([title]);
    ws.mergeCells(row.number, 1, row.number, 3);
    row.height = height;
    const cell = row.getCell(1);
    cell.fill = fill(color);
    cell.font = {
      name: "Calibri",
      size,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = { vertical: "middle", indent: 1, wrapText: true };
  };
  band(
    "RHMS   /   " + t(sheet === "Room" ? "roomDetails" : "propDetails"),
    "FF15344C",
    16,
    36,
  );
  ws.getCell("D1").value = signature;
  band(t("excelInstructions"), "FF28536A", 11, 42);
  const head = ws.addRow([t("excelField"), t("excelValue"), t("excelGuide")]);
  head.height = 26;
  head.eachCell((cell) => {
    cell.fill = fill("FFD5E5EB");
    cell.font = { bold: true, color: { argb: "FF17384B" } };
    cell.alignment = { vertical: "middle", indent: 1 };
  });
  for (const [title, fields] of sections(
    sheet,
    source?.sheet !== "Property" || source.canBill,
  )) {
    band(t(title), "FF08746B", 11, 25);
    for (const f of fields) {
      const value = displayValue(f, source);
      const guide = f.hint ? t(f.hint) : (f.choices?.join(" / ") ?? "");
      const row = ws.addRow([
        t(f.label) + (f.required ? " *" : ""),
        value,
        guide,
        f.key,
      ]);
      row.height = Math.min(
        225,
        Math.max(
          36,
          20 * Math.ceil(guide.length / 40),
          20 * Math.ceil(value.length / 32),
          20 * value.split("\n").length,
        ),
      );
      for (const i of [1, 2, 3]) {
        const cell = row.getCell(i);
        cell.alignment = {
          vertical: "middle",
          horizontal: "left",
          wrapText: true,
          indent: 1,
        };
        cell.font = {
          name: "Calibri",
          size: i === 3 ? 10 : 11,
          bold: i === 1,
          color: {
            argb: i === 2 ? "FF174AB1" : i === 1 ? "FF163A50" : "FF465D6A",
          },
        };
        cell.fill = fill(
          i === 2 ? "FFE6F2FF" : row.number % 2 ? "FFF5F8FA" : "FFFFFFFF",
        );
      }
      const input = row.getCell(2);
      input.numFmt = "@";
      if (f.choices)
        input.dataValidation = {
          type: "list",
          allowBlank: !f.required,
          formulae: ['"' + f.choices.join(",") + '"'],
          showErrorMessage: true,
          error: t("excelChoose"),
        };
    }
  }
}
export async function exportWorkbook(t: Translate, source?: FormDataSource) {
  const book = new Workbook();
  if (source) addSheet(book, source.sheet, t, source);
  else {
    addSheet(book, "Property", t);
    addSheet(book, "Room", t);
  }
  return book.xlsx.writeBuffer();
}

function textValue(cell: Cell, key: string) {
  const v = cell.value;
  if (v == null) return "";
  if (v instanceof Date)
    return v
      .toISOString()
      .slice(...(key === "curfew" ? ([11, 16] as const) : ([0, 10] as const)));
  if (typeof v === "object") {
    if ("richText" in v)
      return v.richText
        .map((r) => r.text)
        .join("")
        .trim();
    if ("hyperlink" in v) return v.text.trim();
    throw new ExcelError("excelInvalid");
  }
  return String(v).trim();
}

function readFields(ws: Worksheet, fields: Field[]) {
  if (ws.getCell("D1").value !== signature || ws.rowCount > 200)
    throw new ExcelError("excelInvalid");
  const cells = new Map<string, Cell>();
  ws.eachRow((row) => {
    const key = row.getCell(4).value;
    if (typeof key !== "string") return;
    if (cells.has(key)) throw new ExcelError("excelInvalid");
    cells.set(key, row.getCell(2));
  });
  const result: Record<string, string | boolean> = {};
  for (const field of fields) {
    const cell = cells.get(field.key);
    if (!cell) throw new ExcelError("excelInvalid");
    const raw = textValue(cell, field.key);
    if (isFlag(field)) {
      if (!/^(yes|no|true|false|0|1|)$/i.test(raw))
        throw new ExcelError(field.label);
      result[field.key] = /^(yes|true|1)$/i.test(raw);
    } else result[field.key] = raw;
  }
  return result;
}
export async function importWorkbook(
  bytes: ArrayBuffer,
  source: FormDataSource,
) {
  if (bytes.byteLength > 2_000_000) throw new ExcelError("excelInvalid");
  const book = new Workbook();
  await book.xlsx.load(bytes, {
    ignoreNodes: ["drawing", "picture", "extLst"],
  });
  const ws = book.getWorksheet(source.sheet);
  if (!ws) throw new ExcelError("excelInvalid");
  const fields = sections(
    source.sheet,
    source.sheet !== "Property" || source.canBill,
  ).flatMap(([, rows]) => rows);
  const data = readFields(ws, fields);
  const reject = (key: string): never => {
    throw new ExcelError(
      fields.find((f) => f.key === key)?.label ?? "excelInvalid",
    );
  };
  if (source.sheet === "Property") {
    const values: Record<string, unknown> = {};
    const billing: Record<string, unknown> = {};
    const amenities: string[] = [];
    for (const [key, value] of Object.entries(data)) {
      const [group, name] = key.split(".");
      if (group === "billing") billing[name] = value;
      else if (group === "amenities") {
        if (value) amenities.push(name);
      } else values[key] = value;
    }
    const parsed = propertySchema.safeParse({
      ...values,
      amenities,
      billing: source.canBill ? billing : null,
    });
    if (!parsed.success) return reject(parsed.error.issues[0].path.join("."));
    return { sheet: "Property" as const, values: parsed.data };
  }
  const { properties, types } = source.options;
  const matches = properties.filter((p) => p.name.trim() === data.propertyId);
  if (matches.length !== 1) throw new ExcelError("excelPropertyMissing");
  const property = matches[0];
  const type = types.find((k) => k.name === data.roomTypeId);
  if (!type) return reject("roomTypeId");
  const currency = data.currency || property.currency;
  const manual = data.defaultDeposit !== "";
  const deposit = manual
    ? data.defaultDeposit
    : (standardDeposit(
        fromKhmerNumber(String(data.rent)),
        property.depositMonths,
        currency === "KHR" ? "KHR" : "USD",
      ) ?? "0");
  const parsed = roomSchema.safeParse({
    ...data,
    tenant: "",
    propertyId: property.id,
    roomTypeId: type.id,
    currency,
    defaultDeposit: deposit,
  });
  if (!parsed.success) return reject(parsed.error.issues[0].path.join("."));
  if (!property.floors.includes(Number(parsed.data.floor)))
    return reject("floor");
  if (
    parsed.data.lastMeterReadingDate &&
    parsed.data.lastMeterReadingDate > localDate()
  )
    return reject("lastMeterReadingDate");
  return {
    sheet: "Room" as const,
    values: { ...parsed.data, floor: String(Number(parsed.data.floor)) },
    manual,
  };
}
