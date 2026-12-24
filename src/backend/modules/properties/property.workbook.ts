import ExcelJS from "exceljs";
import {
  settingsFields,
  settingsValues,
  validateSettings,
  displayOption,
  type SettingsValues,
} from "@/shared/schemas/property-settings";
import {
  laterFields,
  type PropertyInput,
} from "@/shared/schemas/property.schema";

type Issue = { row: number; cell: string; key: string; message: string };
function mapping(book: ExcelJS.Workbook) {
  const form = book.getWorksheet("Property"),
    sheet = book.getWorksheet("Mapping");
  if (
    !sheet ||
    !form ||
    !book.getWorksheet("Lists") ||
    sheet.rowCount > 1000 ||
    sheet.columnCount > 100
  )
    throw Error("Invalid workbook");
  const refs = new Map<string, { cell: string; row: number }>();
  const errors: Issue[] = [];
  const occupied = new Set<string>();
  let header = 0,
    keyCol = 0,
    refCol = 0;
  sheet.eachRow((r, row) => {
    if (!header) {
      r.eachCell((c, i) => {
        const label = c.text.trim().toLowerCase();
        if (label === "machine key") keyCol = i;
        if (label === "cell ref") refCol = i;
      });
      if (keyCol && refCol) header = row;
      else keyCol = refCol = 0;
      return;
    }
    const key = r.getCell(keyCol).text.trim();
    const cell = r
      .getCell(refCol)
      .text.trim()
      .replace(/^'?Property'?!/i, "")
      .replaceAll("$", "")
      .toUpperCase();
    if (!key && !cell) return;
    if (
      !settingsFields.some((f) => f.key === key) ||
      refs.has(key) ||
      occupied.has(cell) ||
      !/^([A-Z]{1,2})[1-9][0-9]{0,3}$/.test(cell)
    ) {
      errors.push({ key, cell, row, message: "Invalid or duplicate mapping" });
      return;
    }
    occupied.add(cell);
    refs.set(key, { cell, row });
  });
  for (const { key } of settingsFields)
    // Older workbooks have no cell for these.
    if (!refs.has(key) && !laterFields.includes(key))
      errors.push({ key, cell: "", row: 0, message: "Missing mapping" });
  return { form, refs, errors };
}
export async function propertyWorkbook(profile?: PropertyInput) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile("docs/templates/RHMS-Property-v4.xlsx");
  const { form, refs, errors } = mapping(book);
  if (errors.length) throw Error("Invalid property template");
  if (profile) {
    const values = settingsValues(profile);
    for (const { key, choices } of settingsFields) {
      const ref = refs.get(key);
      if (!ref) continue;
      const cell = form.getCell(ref.cell);
      const value = values[key];
      cell.value = value ? (choices ? displayOption(value) : value) : null;
    }
  }
  return book;
}

export async function readPropertyWorkbook(
  bytes: ArrayBuffer,
): Promise<{ errors: Issue[]; values?: SettingsValues; data?: PropertyInput }> {
  const book = new ExcelJS.Workbook();
  const buffer = Buffer.from(bytes);
  // Bound the archive size and the declared expanded payload before parsing.
  const end = buffer.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (end < 0 || buffer.length > 2000000) throw Error("Invalid archive");
  let offset = buffer.readUInt32LE(end + 16),
    size = 0;
  const count = buffer.readUInt16LE(end + 10);
  if (count > 128) throw Error("Too many entries");
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50)
      throw Error("Invalid archive");
    size += buffer.readUInt32LE(offset + 24);
    if (size > 16000000) throw Error("Workbook too large");
    offset +=
      46 +
      buffer.readUInt16LE(offset + 28) +
      buffer.readUInt16LE(offset + 30) +
      buffer.readUInt16LE(offset + 32);
  }
  await book.xlsx.load(bytes, {
    ignoreNodes: [
      "drawing",
      "picture",
      "extLst",
      "dataValidations",
      "conditionalFormatting",
    ],
  });
  const { form, refs, errors } = mapping(book);
  const values: SettingsValues = {};
  for (const [key, { cell, row }] of refs) {
    const value = form.getCell(cell).value;
    if (value instanceof Date && key === "curfew")
      values[key] = value.toISOString().slice(11, 16);
    else if (value === null || value === undefined) values[key] = "";
    else if (typeof value === "string" || typeof value === "number") {
      if (
        typeof value === "number" &&
        ["ownerPhone", "managerPhone", "billing.accountNumber"].includes(key)
      )
        errors.push({
          row,
          cell,
          key,
          message: "Format as text to preserve leading zeros",
        });
      values[key] = String(value).trim();
    } else errors.push({ row, cell, key, message: "Expected a plain value" });
  }
  const result = validateSettings(values);
  for (const issue of result.errors) {
    const ref = refs.get(issue.key);
    if (ref && !errors.some((e) => e.key === issue.key))
      errors.push({ ...ref, ...issue });
  }
  return errors.length
    ? { errors: errors.sort((a, b) => a.row - b.row) }
    : { errors, values, data: result.data };
}
