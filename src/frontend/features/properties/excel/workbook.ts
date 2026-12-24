import { Workbook, type Cell, type Worksheet } from "exceljs";
import {
  propertySchema,
  type PropertyInput,
} from "@/shared/schemas/property.schema";
import { roomSchema, type RoomInput } from "@/shared/schemas/room.schema";
import type {
  PropertyList,
  RoomFormOptions,
} from "@/shared/types/property.types";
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
const ink = "FF232E3A";
const muted = "FF53606D";
const paper = "FFFFFFFF";
const section = "FFE9EDF0";
const keyRowBg = "FFF8F9FA";
const rule = "FFB3BDC5";
const thinRule = "FFD6DCE2";
const templateRows = 50;
// Single light-blue accent palette paired with clean neutral grays.
const lightBlue = "FFE8F1FA";
const lightBlueBorder = "FFA9C6E2";
const navy = ink;
const navySoft = lightBlue;
const navyAccent = lightBlueBorder;
const codeBg = paper;
const labelBg = "FFF8FAFC";
const cellBorderColor = "FFCBD5E1";
const mutedSlate = "FF64748B";
const yesBg = lightBlue;
const yesBorder = lightBlueBorder;
const yesText = ink;
const noBg = paper;
const noBorder = "FFE2E8F0";
const reqMissingBg = paper;
const reqMissingText = mutedSlate;
const signBg = "FFF8FAFC";
const fill = (argb: string) =>
  ({ type: "pattern", pattern: "solid", fgColor: { argb } }) as const;
const borderThin = { style: "thin" as const, color: { argb: thinRule } };
const borderRule = { style: "thin" as const, color: { argb: rule } };
const formThin = { style: "thin" as const, color: { argb: cellBorderColor } };
const formNavy = { style: "thin" as const, color: { argb: navyAccent } };
const formDashed = { style: "dashed" as const, color: { argb: mutedSlate } };
const khmerRange = /[\u1780-\u17FF]/;

function applyWorkbookFont(book: Workbook, t: Translate) {
  const khmerLocale = khmerRange.test(t("propDetails"));
  book.eachSheet((ws) => {
    ws.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        if (cell.font?.name === "Consolas") return;
        const text = typeof cell.value === "string" ? cell.value : "";
        if (khmerLocale || khmerRange.test(text)) {
          cell.font = { ...cell.font, name: "Hanuman" };
        }
      });
    });
  });
}

function columnLetter(index: number) {
  let col = "";
  let n = index;
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function addListsSheet(book: Workbook, fields: Field[], t: Translate) {
  const existing = book.getWorksheet("Lists");
  const lists =
    existing ??
    book.addWorksheet("Lists", {
      views: [{ showGridLines: true }],
    });
  const ranges = new Map<string, string>();
  const seenLists = new Map<string, string>();
  let col = 1;
  for (const f of fields) {
    if (!f.choices?.length) continue;
    const labels = f.choices.map((c) => localizedChoiceLabel(f, c, t));
    const sig = labels.join("\u0000");
    const cached = seenLists.get(sig);
    if (cached) {
      ranges.set(f.key, cached);
      continue;
    }
    const letter = columnLetter(col);
    const head = lists.getCell(1, col);
    head.value = isFlag(f)
      ? `${localizedChoiceLabel(f, "Yes", t)} / ${localizedChoiceLabel(f, "No", t)}`
      : t(f.label);
    head.font = { name: "Aptos", size: 10, bold: true, color: { argb: ink } };
    head.fill = fill(lightBlue);
    head.alignment = { vertical: "middle", horizontal: "center" };
    labels.forEach((label, idx) => {
      const cell = lists.getCell(idx + 2, col);
      cell.value = label;
      cell.font = { name: "Aptos", size: 10, color: { argb: ink } };
      cell.numFmt = "@";
    });
    lists.getColumn(col).width = Math.max(
      14,
      ...labels.map((l) => l.length + 4),
      String(head.value).length + 4,
    );
    const range = `Lists!$${letter}$2:$${letter}$${labels.length + 1}`;
    seenLists.set(sig, range);
    ranges.set(f.key, range);
    col++;
  }
  if (col === 1 && !existing) {
    lists.getCell("A1").value = t("excelField");
  }
  return ranges;
}

function fieldWidth(field: Field, label: string, sampleValue: string) {
  const wideKeys = new Set([
    "name",
    "address",
    "description",
    "mapsUrl",
    "houseRules",
    "billing.paymentNote",
  ]);
  const base = Math.max(label.length + 4, field.key.length + 3, 14);
  if (wideKeys.has(field.key)) {
    return Math.min(40, Math.max(base, sampleValue.length + 4, 24));
  }
  return Math.min(28, Math.max(base, sampleValue.length + 4));
}

function uniqueFormSheetName(
  label: string,
  used: Set<string>,
  prefix = "Form - ",
  fallback = "Form",
) {
  const cleaned = label
    .replace(/[\\/?*[\]:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const base = cleaned ? `${prefix}${cleaned}` : fallback;
  let candidate = base.slice(0, 31).trim();
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${counter++})`;
    candidate = base.slice(0, Math.max(1, 31 - suffix.length)).trim() + suffix;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function addPropertyImportSheet(
  book: Workbook,
  t: Translate,
  sources?:
    | Extract<FormDataSource, { sheet: "Property" }>
    | Extract<FormDataSource, { sheet: "Property" }>[],
  deferLists = false,
) {
  const records = Array.isArray(sources)
    ? sources
    : sources
      ? [sources]
      : [];
  const canBill = records.length ? records.some((r) => r.canBill) : true;
  const grouped = sections("Property", canBill);
  const allFields = grouped.flatMap(([, fields]) => fields);
  const lastRow = Math.max(3 + records.length, templateRows);
  const ws = book.addWorksheet("Import", {
    views: [{ state: "frozen", ySplit: 3, xSplit: 1, showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 0,
      fitToHeight: 1,
      printTitlesRow: "1:3",
    },
  });

  // Row 1: Merged section headers
  const sectionRow = ws.getRow(1);
  sectionRow.height = 26;
  // Row 2: Localized display headers (* for required)
  const labelRow = ws.getRow(2);
  labelRow.height = 28;
  // Row 3: Locked machine key row (hidden so users only see localized headers)
  const keyRow = ws.getRow(3);
  keyRow.height = 20;
  keyRow.hidden = true;

  let col = 1;
  grouped.forEach(([title, fields], sectionIndex) => {
    const startCol = col;
    const endCol = col + fields.length - 1;
    if (endCol > startCol) {
      ws.mergeCells(1, startCol, 1, endCol);
    }
    const sectionCell = sectionRow.getCell(startCol);
    sectionCell.value = `${sectionIndex + 1}. ${t(title)}`;
    sectionCell.fill = fill(navySoft);
    sectionCell.font = {
      name: "Aptos",
      size: 11,
      bold: true,
      color: { argb: navy },
    };
    sectionCell.alignment = {
      vertical: "middle",
      horizontal: "left",
      indent: 1,
      wrapText: false,
    };
    for (let c = startCol; c <= endCol; c++) {
      const cell = sectionRow.getCell(c);
      cell.fill = fill(navySoft);
      cell.border = {
        top: formNavy,
        bottom: formNavy,
        left: c === startCol ? formNavy : undefined,
        right: c === endCol ? formNavy : undefined,
      };
    }

    for (const f of fields) {
      const label = t(f.label) + (f.required ? " *" : "");
      const longestSample = records.reduce((longest, rec) => {
        if (f.key.startsWith("billing.") && !rec.canBill) return longest;
        const raw = displayValue(f, rec);
        const text = f.choices ? localizedChoiceLabel(f, raw, t) : raw;
        return text.length > longest.length ? text : longest;
      }, f.initial ?? "");

      const labelCell = labelRow.getCell(col);
      labelCell.value = label;
      labelCell.fill = fill(labelBg);
      labelCell.font = {
        name: "Aptos",
        size: 10,
        bold: true,
        color: { argb: navy },
      };
      labelCell.alignment = {
        vertical: "middle",
        horizontal: "left",
        indent: 1,
        wrapText: true,
      };
      labelCell.border = {
        top: formThin,
        bottom: formThin,
        left: formThin,
        right: col === endCol ? formNavy : formThin,
      };

      const keyCell = keyRow.getCell(col);
      keyCell.value = f.key;
      keyCell.fill = fill(keyRowBg);
      keyCell.font = {
        name: "Consolas",
        size: 9,
        color: { argb: mutedSlate },
      };
      keyCell.alignment = {
        vertical: "middle",
        horizontal: "left",
        indent: 1,
      };
      keyCell.border = {
        top: borderThin,
        bottom: borderRule,
        left: borderThin,
        right: col === endCol ? borderRule : borderThin,
      };
      if (col === 1) {
        keyCell.note = "Locked machine key row — do not edit";
      }

      ws.getColumn(col).width = fieldWidth(f, label, longestSample);
      col++;
    }
  });

  // Add reference dropdown lists sheet (or defer so Room sits before Lists)
  const applyValidations = (existingRanges?: Map<string, string>) => {
    const listRanges = existingRanges ?? addListsSheet(book, allFields, t);
    for (let r = 4; r <= lastRow; r++) {
      const row = ws.getRow(r);
      allFields.forEach((f, idx) => {
        const range = listRanges.get(f.key);
        if (!range) return;
        row.getCell(idx + 1).dataValidation = {
          type: "list",
          allowBlank: !f.required,
          formulae: [range],
          showErrorMessage: true,
          error: t("excelChoose"),
        };
      });
    }
  };

  // Row 4+: Data rows (when exporting properties) + blank rows ready for bulk entry
  for (let r = 4; r <= lastRow; r++) {
    const row = ws.getRow(r);
    row.height = 24;
    const record = records[r - 4];
    allFields.forEach((f, idx) => {
      const c = idx + 1;
      const cell = row.getCell(c);
      if (record) {
        if (f.key.startsWith("billing.") && !record.canBill) {
          cell.value = "";
        } else {
          const raw = displayValue(f, record);
          cell.value = f.choices ? localizedChoiceLabel(f, raw, t) : raw;
        }
      } else if (r === 4) {
        cell.value = "";
      }
      cell.font = {
        name: "Aptos",
        size: 10,
        color: { argb: ink },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          f.key === "floors" || f.key.endsWith("Rate") ? "right" : "left",
        indent: 1,
        wrapText: false,
      };
      cell.numFmt = "@";
      cell.border = {
        top: borderThin,
        bottom: borderThin,
        left: borderThin,
        right: borderThin,
      };
    });
  }
  if (!deferLists) applyValidations();
  return applyValidations;
}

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

// Keep codes such as USD and VIP intact. Accept older dropdown values on import.
function choiceLabel(value: string) {
  if (!value || (!value.includes("_") && /^[A-Z]/.test(value))) return value;
  return (
    value[0].toUpperCase() + value.slice(1).toLowerCase().replaceAll("_", " ")
  );
}

function choiceTranslationKey(field: Field, value: string) {
  if (!value) return null;
  if (isFlag(field))
    return value === "Yes" ? "roomYes" : value === "No" ? "roomNo" : null;
  if (field.key === "type") return "propType_" + value;
  if (field.key === "status") {
    return field.choices?.includes("available") ? value : "propStatus_" + value;
  }
  if (field.key === "billing.waterBasis") return "propWaterBasis_" + value;
  if (field.key === "billing.lateFeeType") return "propLateFee_" + value;
  if (field.key === "furnishingStatus") return "room_" + value;
  return null;
}

function localizedChoiceLabel(field: Field, value: string, t?: Translate) {
  if (!value) return value;
  if (t) {
    const key = choiceTranslationKey(field, value);
    if (key) {
      const translated = t(key);
      if (translated && translated !== key) return translated;
    }
  }
  return choiceLabel(value);
}

function addSheet(
  book: Workbook,
  sheet: Sheet,
  t: Translate,
  source?: FormDataSource,
) {
  const ws = book.addWorksheet(sheet, {
    views: [{ state: "frozen", ySplit: 3, showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: "1:3",
    },
  });
  ws.columns = [
    { width: 30 },
    { width: 46 },
    { width: 42 },
    { width: 22, hidden: true },
  ];
  const band = (
    title: string,
    size: number,
    height: number,
    background = paper,
  ) => {
    const row = ws.addRow([title]);
    ws.mergeCells(row.number, 1, row.number, 3);
    row.height = height;
    const cell = row.getCell(1);
    cell.fill = fill(background);
    cell.font = {
      name: "Aptos",
      size,
      bold: size > 10,
      color: { argb: size > 10 ? ink : muted },
    };
    cell.alignment = { vertical: "middle", indent: 1, wrapText: true };
  };
  band(t(sheet === "Room" ? "roomDetails" : "propDetails"), 16, 36);
  ws.getCell("D1").value = signature;
  band(t("excelInstructions"), 10, 32);
  const head = ws.addRow([t("excelField"), t("excelValue"), t("excelGuide")]);
  head.height = 26;
  head.eachCell((cell) => {
    cell.fill = fill(ink);
    cell.font = { name: "Aptos", bold: true, color: { argb: paper } };
    cell.alignment = { vertical: "middle", indent: 1 };
  });
  for (const [title, fields] of sections(
    sheet,
    source?.sheet !== "Property" || source.canBill,
  )) {
    band(t(title), 11, 25, section);
    for (const f of fields) {
      const raw = displayValue(f, source);
      const value = f.choices ? choiceLabel(raw) : raw;
      const guide = f.hint
        ? t(f.hint)
        : f.choices && !isFlag(f)
          ? t("excelChoose")
          : "";
      const row = ws.addRow([
        t(f.label) + (f.required ? " *" : ""),
        value,
        guide,
        f.key,
      ]);
      row.height = Math.min(
        225,
        Math.max(
          26,
          18 * Math.ceil(guide.length / 34),
          20 * Math.ceil(value.length / 38),
          18 * Math.ceil(t(f.label).length / 24),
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
          name: "Aptos",
          size: i === 3 ? 10 : 11,
          bold: i === 1 && f.required,
          color: { argb: i === 3 ? muted : ink },
        };
        cell.fill = fill(i === 2 ? "FFF5F6F7" : paper);
      }
      const input = row.getCell(2);
      input.border = { bottom: { style: "thin", color: { argb: rule } } };
      input.numFmt = "@";
      if (f.choices)
        input.dataValidation = {
          type: "list",
          allowBlank: !f.required,
          formulae: ['"' + f.choices.map(choiceLabel).join(",") + '"'],
          showErrorMessage: true,
          error: t("excelChoose"),
        };
    }
  }
}
function addPropertiesSummarySheet(
  book: Workbook,
  t: Translate,
  list: PropertyList,
) {
  const sheet = book.addWorksheet("Properties", {
    views: [{ state: "frozen", ySplit: 1, xSplit: 1 }],
  });
  const keys = [
    "propCode",
    "propName",
    "propAddress",
    "propType",
    "status",
    "rooms",
    "occupied",
    "available",
    "maintenance",
  ];
  const widths = [18, 32, 55, 24, 22, 15, 18, 18, 21];
  sheet.columns = keys.map((key, index) => ({
    header: t(key),
    width: widths[index],
  }));
  const header = sheet.getRow(1);
  header.height = 30;
  header.eachCell((cell) => {
    cell.fill = fill(lightBlue);
    cell.font = { name: "Aptos", bold: true, color: { argb: ink } };
    cell.alignment = { vertical: "middle", indent: 1 };
    cell.border = {
      top: formNavy,
      bottom: formNavy,
      right: formNavy,
    };
  });
  for (const property of list.rows) {
    const row = sheet.addRow([
      property.code,
      property.name,
      property.address,
      t("propType_" + property.type),
      t(property.archived ? "propArchived" : "propStatus_" + property.status),
      property.rooms,
      property.occupied,
      property.available,
      property.maintenance,
    ]);
    row.height = 24;
    row.eachCell((cell, colNumber) => {
      cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
      cell.font = { name: "Aptos", size: 10, color: { argb: ink } };
      cell.border = {
        top: formThin,
        bottom: formThin,
        left: formThin,
        right: formThin,
      };
      if (row.number % 2 === 0) cell.fill = fill(labelBg);
      if (colNumber === 5) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }
    });
  }
  sheet.autoFilter = "A1:I" + sheet.rowCount;
}

export async function exportProperties(t: Translate, list: PropertyList) {
  const book = new Workbook();
  addPropertiesSummarySheet(book, t, list);
  // Include the colored One-Page Intake Form and horizontal bulk Import sheet.
  addPropertyFormSheet(book, t);
  addPropertyImportSheet(book, t);
  applyWorkbookFont(book, t);
  return book.xlsx.writeBuffer();
}

export async function exportPropertyForms(
  t: Translate,
  list: PropertyList,
  records: Extract<FormDataSource, { sheet: "Property" }>[],
) {
  const book = new Workbook();
  addPropertiesSummarySheet(book, t, list);
  const applyLists = addPropertyImportSheet(book, t, records, true);
  const used = new Set(["properties", "import", "lists"]);
  if (records.length) {
    for (const record of records) {
      const label =
        record.values.code?.trim() || record.values.name?.trim() || "Property";
      const sheetName = uniqueFormSheetName(label, used);
      addPropertyFormSheet(book, t, record, sheetName);
    }
  } else {
    addPropertyFormSheet(book, t);
  }
  applyLists();
  applyWorkbookFont(book, t);
  return book.xlsx.writeBuffer();
}

function addPropertyFormSheet(
  book: Workbook,
  t: Translate,
  source?: Extract<FormDataSource, { sheet: "Property" }>,
  sheetName = "Form",
) {
  const canBill = source?.canBill ?? true;
  const allFields = sections("Property", canBill).flatMap(
    ([, fields]) => fields,
  );
  const byKey = new Map(allFields.map((f) => [f.key, f]));
  const val = (key: string) => {
    const f = byKey.get(key);
    if (!f) return "";
    const raw = source ? displayValue(f, source) : "";
    return f.choices ? localizedChoiceLabel(f, raw, t) : raw;
  };
  const isRequiredField = (key: string) => byKey.get(key)?.required ?? false;
  const requiredFields = allFields.filter((f) => f.required);
  const completedCount = requiredFields.filter(
    (f) => source && displayValue(f, source).trim() !== "",
  ).length;
  const totalRequired = requiredFields.length;

  const ws = book.addWorksheet(sheetName, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.35,
        bottom: 0.35,
        header: 0.15,
        footer: 0.15,
      },
    },
  });

  // 8-column two-panel grid: A:B = Left, C = Gutter, D:H = Right (D:E label, F:H value; or D+E | F | G+H for amenities)
  ws.columns = [
    { width: 24 }, // A: Left label
    { width: 29 }, // B: Left value
    { width: 3 }, // C: Gutter
    { width: 18 }, // D: Right label / Amenity 1 label
    { width: 9 }, // E: Right label ext / Amenity 1 badge
    { width: 2 }, // F: Amenity gap
    { width: 18 }, // G: Right value / Amenity 2 label
    { width: 9 }, // H: Right value ext / Amenity 2 badge
  ];

  // Title banner (rows 1–2)
  ws.getRow(1).height = 28;
  ws.getRow(2).height = 18;
  ws.mergeCells("A1:B1");
  ws.getCell("A1").value = t("propDetails");
  ws.getCell("A1").font = {
    name: "Aptos",
    size: 14,
    bold: true,
    color: { argb: ink },
  };
  ws.getCell("A1").alignment = { vertical: "middle", indent: 1 };

  const code = source?.values.code?.trim() ?? "";
  ws.mergeCells("D1:E1");
  if (code) {
    ws.getCell("D1").value = code;
    ws.getCell("D1").font = {
      name: "Consolas",
      size: 10,
      bold: true,
      color: { argb: ink },
    };
    ws.getCell("D1").fill = fill(codeBg);
    ws.getCell("D1").border = {
      top: formNavy,
      bottom: formNavy,
      left: formNavy,
      right: formNavy,
    };
    ws.getCell("D1").alignment = {
      vertical: "middle",
      horizontal: "center",
    };
  }

  ws.mergeCells("F1:H1");
  ws.getCell("F1").value =
    `${completedCount} / ${totalRequired} ${t("excelRequired")}`;
  ws.getCell("F1").font = {
    name: "Aptos",
    size: 9,
    bold: true,
    color: { argb: ink },
  };
  ws.getCell("F1").fill = fill(paper);
  ws.getCell("F1").border = {
    top: formNavy,
    bottom: formNavy,
    left: formNavy,
    right: formNavy,
  };
  ws.getCell("F1").alignment = {
    vertical: "middle",
    horizontal: "center",
  };

  for (let c = 1; c <= 8; c++) {
    const r1 = ws.getCell(1, c);
    if (c <= 3 || (c >= 4 && c <= 5 && !code)) {
      r1.fill = fill(lightBlue);
    }
    const r2 = ws.getCell(2, c);
    r2.fill = fill(lightBlue);
    r2.border = { bottom: formNavy };
  }
  ws.mergeCells("A2:H2");
  ws.getCell("A2").value = t("excelInstructions");
  ws.getCell("A2").font = {
    name: "Aptos",
    size: 9,
    color: { argb: mutedSlate },
  };
  ws.getCell("A2").alignment = { vertical: "middle", indent: 1 };

  ws.getRow(3).height = 8; // Breathing room under header

  const drawSectionHeader = (
    rowNum: number,
    startCol: number,
    endCol: number,
    title: string,
  ) => {
    if (endCol > startCol) ws.mergeCells(rowNum, startCol, rowNum, endCol);
    const cell = ws.getCell(rowNum, startCol);
    cell.value = title;
    cell.font = {
      name: "Aptos",
      size: 10,
      bold: true,
      color: { argb: navy },
    };
    cell.alignment = { vertical: "middle", indent: 1 };
    for (let c = startCol; c <= endCol; c++) {
      const cc = ws.getCell(rowNum, c);
      cc.fill = fill(navySoft);
      cc.border = {
        top: formNavy,
        bottom: formNavy,
        left: c === startCol ? formNavy : undefined,
        right: c === endCol ? formNavy : undefined,
      };
    }
    ws.getRow(rowNum).height = Math.max(ws.getRow(rowNum).height ?? 0, 21);
  };

  const drawFieldRow = (
    rowNum: number,
    side: "left" | "right",
    fieldKey: string,
    isLast = false,
  ) => {
    const f = byKey.get(fieldKey);
    if (!f) return;
    const req = isRequiredField(fieldKey);
    const raw = val(fieldKey);
    const missing = req && source !== undefined && raw.trim() === "";
    const labelText = t(f.label) + (req ? " *" : "");
    const valueText = missing ? t("excelRequired") + "..." : raw;

    const lStart = side === "left" ? 1 : 4;
    const lEnd = side === "left" ? 1 : 5;
    const vStart = side === "left" ? 2 : 6;
    const vEnd = side === "left" ? 2 : 8;

    if (lEnd > lStart) ws.mergeCells(rowNum, lStart, rowNum, lEnd);
    if (vEnd > vStart) ws.mergeCells(rowNum, vStart, rowNum, vEnd);

    const lCell = ws.getCell(rowNum, lStart);
    lCell.value = labelText;
    lCell.font = {
      name: "Aptos",
      size: 9,
      bold: req,
      color: { argb: ink },
    };
    lCell.alignment = { vertical: "middle", indent: 1, wrapText: true };

    const vCell = ws.getCell(rowNum, vStart);
    vCell.value = valueText;
    vCell.font = {
      name: "Aptos",
      size: 9,
      italic: missing,
      color: { argb: missing ? reqMissingText : ink },
    };
    vCell.alignment = {
      vertical: "middle",
      indent: 1,
      wrapText: true,
    };
    vCell.numFmt = "@";

    for (let c = lStart; c <= lEnd; c++) {
      const cc = ws.getCell(rowNum, c);
      cc.fill = fill(labelBg);
      cc.border = {
        top: formThin,
        bottom: isLast ? formNavy : formThin,
        left: c === lStart ? formNavy : undefined,
        right: c === lEnd ? formThin : undefined,
      };
    }
    for (let c = vStart; c <= vEnd; c++) {
      const cc = ws.getCell(rowNum, c);
      cc.fill = fill(missing ? reqMissingBg : paper);
      cc.border = {
        top: formThin,
        bottom: isLast ? formNavy : formThin,
        left: c === vStart ? formThin : undefined,
        right: c === vEnd ? formNavy : undefined,
      };
    }
    ws.getRow(rowNum).height = Math.max(
      ws.getRow(rowNum).height ?? 0,
      fieldKey === "houseRules" && valueText.length > 40 ? 34 : 20,
    );
  };

  // Left panel sections
  let leftRow = 4;
  const leftSections: Array<[string, string[]]> = [
    ["1. " + t("excelRequired"), ["name", "type", "status", "floors"]],
    [
      "2. " + t("propAddress"),
      [
        "address",
        "district",
        "province",
        "country",
        "commune",
        "postalCode",
      ],
    ],
    [
      "3. " + t("propPanelContacts"),
      [
        "ownerName",
        "ownerPhone",
        "ownerEmail",
        "managerName",
        "managerPhone",
        "managerEmail",
        "emergencyContact",
      ],
    ],
    [
      t("propDetails"),
      ["code", "description", "latitude", "longitude", "mapsUrl"],
    ],
  ];
  for (const [title, keys] of leftSections) {
    drawSectionHeader(leftRow++, 1, 2, title);
    keys.forEach((key, idx) =>
      drawFieldRow(leftRow++, "left", key, idx === keys.length - 1),
    );
    ws.getRow(leftRow).height = Math.max(ws.getRow(leftRow).height ?? 0, 8);
    leftRow++;
  }

  // Right panel sections
  let rightRow = 4;
  let sectionNo = 4;
  if (canBill) {
    const billSections: Array<[string, string[]]> = [
      [
        `${sectionNo++}. ` + t("propPanelTerms"),
        [
          "billing.currency",
          "billing.electricityRate",
          "billing.waterBasis",
          "billing.waterRate",
          "billing.dueDay",
        ],
      ],
      [
        `${sectionNo++}. ` + t("propTerms"),
        [
          "billing.depositMonths",
          "billing.trashFee",
          "billing.wifiFee",
          "billing.motorbikeFee",
          "billing.carFee",
          "billing.commonFee",
          "billing.lateFeeType",
          "billing.lateFeeValue",
          "billing.graceDays",
        ],
      ],
      [
        `${sectionNo++}. ` + t("propPayment"),
        [
          "billing.bankName",
          "billing.accountName",
          "billing.accountNumber",
          "billing.paymentNote",
        ],
      ],
    ];
    for (const [title, keys] of billSections) {
      drawSectionHeader(rightRow++, 4, 8, title);
      keys.forEach((key, idx) =>
        drawFieldRow(rightRow++, "right", key, idx === keys.length - 1),
      );
      ws.getRow(rightRow).height = Math.max(ws.getRow(rightRow).height ?? 0, 8);
      rightRow++;
    }
  }

  // Amenities 2-column badge grid
  drawSectionHeader(rightRow++, 4, 8, `${sectionNo++}. ` + t("propAmenities"));
  const amenityKeys = [
    "parking",
    "elevator",
    "cctv",
    "wifi",
    "laundry_area",
    "security_guard",
    "backup_generator",
    "swimming_pool",
  ];
  for (let i = 0; i < amenityKeys.length; i += 2) {
    const r = rightRow++;
    ws.getRow(r).height = Math.max(ws.getRow(r).height ?? 0, 21);
    const pair = [amenityKeys[i], amenityKeys[i + 1]];
    pair.forEach((key, sideIdx) => {
      if (!key) return;
      const checked = source
        ? source.values.amenities.some((a) => a === key)
        : false;
      const lCol = sideIdx === 0 ? 4 : 7;
      const bCol = sideIdx === 0 ? 5 : 8;
      const lCell = ws.getCell(r, lCol);
      const bCell = ws.getCell(r, bCol);
      lCell.value = t("propAmenity_" + key);
      lCell.font = {
        name: "Aptos",
        size: 9,
        bold: checked,
        color: { argb: checked ? yesText : mutedSlate },
      };
      lCell.fill = fill(checked ? yesBg : noBg);
      lCell.alignment = { vertical: "middle", indent: 1 };
      lCell.border = {
        top: checked ? { style: "thin", color: { argb: yesBorder } } : { style: "thin", color: { argb: noBorder } },
        bottom: checked ? { style: "thin", color: { argb: yesBorder } } : { style: "thin", color: { argb: noBorder } },
        left: checked ? { style: "thin", color: { argb: yesBorder } } : { style: "thin", color: { argb: noBorder } },
      };

      const yesTextLabel = t("roomYes") === "roomYes" ? "Yes" : t("roomYes");
      const noTextLabel = t("roomNo") === "roomNo" ? "No" : t("roomNo");
      bCell.value = source
        ? checked
          ? `✓ ${yesTextLabel}`
          : noTextLabel
        : "";
      bCell.font = {
        name: "Aptos",
        size: 9,
        bold: checked,
        color: { argb: checked ? yesText : mutedSlate },
      };
      bCell.fill = fill(checked ? yesBg : noBg);
      bCell.alignment = { vertical: "middle", horizontal: "center" };
      bCell.border = {
        top: checked ? { style: "thin", color: { argb: yesBorder } } : { style: "thin", color: { argb: noBorder } },
        bottom: checked ? { style: "thin", color: { argb: yesBorder } } : { style: "thin", color: { argb: noBorder } },
        right: checked ? { style: "thin", color: { argb: yesBorder } } : { style: "thin", color: { argb: noBorder } },
      };
    });
  }
  ws.getRow(rightRow).height = Math.max(ws.getRow(rightRow).height ?? 0, 8);
  rightRow++;

  // House Rules
  drawSectionHeader(
    rightRow++,
    4,
    8,
    `${sectionNo++}. ` + t("propPanelRules"),
  );
  const ruleKeys = ["curfew", "petsAllowed", "smokingAllowed", "houseRules"];
  ruleKeys.forEach((key, idx) =>
    drawFieldRow(rightRow++, "right", key, idx === ruleKeys.length - 1),
  );

  // Signature block across the bottom
  const sigTop = Math.max(leftRow, rightRow) + 1;
  ws.getRow(sigTop - 1).height = 10;
  ws.getRow(sigTop).height = 22;
  ws.getRow(sigTop + 1).height = 22;
  ws.getRow(sigTop + 2).height = 20;

  const year = new Date().getFullYear();
  const ownerName = source?.values.ownerName?.trim() || "";
  const drawSigBox = (
    startCol: number,
    endCol: number,
    heading: string,
    signer: string,
  ) => {
    ws.mergeCells(sigTop, startCol, sigTop, endCol);
    ws.mergeCells(sigTop + 1, startCol, sigTop + 1, endCol);
    ws.mergeCells(sigTop + 2, startCol, sigTop + 2, endCol);

    const hCell = ws.getCell(sigTop, startCol);
    hCell.value = heading;
    hCell.font = {
      name: "Aptos",
      size: 9,
      bold: true,
      color: { argb: navy },
    };
    hCell.alignment = { vertical: "middle", indent: 1 };

    const lineCell = ws.getCell(sigTop + 1, startCol);
    lineCell.value = "";
    lineCell.alignment = { vertical: "bottom" };

    const fCell = ws.getCell(sigTop + 2, startCol);
    fCell.value = `${signer}          Date: ___ / ___ / ${year}`;
    fCell.font = {
      name: "Aptos",
      size: 9,
      color: { argb: mutedSlate },
    };
    fCell.alignment = { vertical: "middle", indent: 1 };

    for (let r = sigTop; r <= sigTop + 2; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const cc = ws.getCell(r, c);
        cc.fill = fill(signBg);
        cc.border = {
          top: r === sigTop ? formDashed : undefined,
          bottom:
            r === sigTop + 2
              ? formDashed
              : r === sigTop + 1
                ? formThin
                : undefined,
          left: c === startCol ? formDashed : undefined,
          right: c === endCol ? formDashed : undefined,
        };
      }
    }
  };

  drawSigBox(1, 2, t("propOwnerName") + " — Signature", ownerName ? `Name: ${ownerName}` : "Name: ________________");
  drawSigBox(4, 8, "Verified By — Admin / Manager", "Admin / Manager");

  ws.pageSetup.printArea = `A1:H${sigTop + 2}`;
}

function addRoomImportSheet(
  book: Workbook,
  t: Translate,
  sources?:
    | Extract<FormDataSource, { sheet: "Room" }>
    | Extract<FormDataSource, { sheet: "Room" }>[],
  sheetName = "Room Import",
  deferLists = false,
) {
  const records = Array.isArray(sources)
    ? sources
    : sources
      ? [sources]
      : [];
  const grouped = sections("Room");
  const allFields = grouped.flatMap(([, fields]) => fields);
  const lastRow = Math.max(3 + records.length, templateRows);
  const ws = book.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 3, xSplit: 1, showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 0,
      fitToHeight: 1,
      printTitlesRow: "1:3",
    },
  });

  const sectionRow = ws.getRow(1);
  sectionRow.height = 26;
  const labelRow = ws.getRow(2);
  labelRow.height = 28;
  const keyRow = ws.getRow(3);
  keyRow.height = 20;
  keyRow.hidden = true;

  let col = 1;
  grouped.forEach(([title, fields], sectionIndex) => {
    const startCol = col;
    const endCol = col + fields.length - 1;
    if (endCol > startCol) {
      ws.mergeCells(1, startCol, 1, endCol);
    }
    const sectionCell = sectionRow.getCell(startCol);
    sectionCell.value = `${sectionIndex + 1}. ${t(title)}`;
    sectionCell.fill = fill(navySoft);
    sectionCell.font = {
      name: "Aptos",
      size: 11,
      bold: true,
      color: { argb: navy },
    };
    sectionCell.alignment = {
      vertical: "middle",
      horizontal: "left",
      indent: 1,
      wrapText: false,
    };
    for (let c = startCol; c <= endCol; c++) {
      const cell = sectionRow.getCell(c);
      cell.fill = fill(navySoft);
      cell.border = {
        top: formNavy,
        bottom: formNavy,
        left: c === startCol ? formNavy : undefined,
        right: c === endCol ? formNavy : undefined,
      };
    }

    for (const f of fields) {
      const label = t(f.label) + (f.required ? " *" : "");
      const longestSample = records.reduce((longest, rec) => {
        const raw = displayValue(f, rec);
        const text = f.choices ? choiceLabel(raw) : raw;
        return text.length > longest.length ? text : longest;
      }, f.initial ?? "");

      const labelCell = labelRow.getCell(col);
      labelCell.value = label;
      labelCell.fill = fill(labelBg);
      labelCell.font = {
        name: "Aptos",
        size: 10,
        bold: true,
        color: { argb: navy },
      };
      labelCell.alignment = {
        vertical: "middle",
        horizontal: "left",
        indent: 1,
        wrapText: true,
      };
      labelCell.border = {
        top: formThin,
        bottom: formThin,
        left: formThin,
        right: col === endCol ? formNavy : formThin,
      };

      const keyCell = keyRow.getCell(col);
      keyCell.value = f.key;
      keyCell.fill = fill(keyRowBg);
      keyCell.font = {
        name: "Consolas",
        size: 9,
        color: { argb: mutedSlate },
      };
      keyCell.alignment = {
        vertical: "middle",
        horizontal: "left",
        indent: 1,
      };
      keyCell.border = {
        top: borderThin,
        bottom: borderRule,
        left: borderThin,
        right: col === endCol ? borderRule : borderThin,
      };
      if (col === 1) {
        keyCell.note = "Locked machine key row — do not edit";
      }

      ws.getColumn(col).width = fieldWidth(f, label, longestSample);
      col++;
    }
  });

  const applyValidations = (existingRanges?: Map<string, string>) => {
    const listRanges = existingRanges ?? addListsSheet(book, allFields, t);
    for (let r = 4; r <= lastRow; r++) {
      const row = ws.getRow(r);
      allFields.forEach((f, idx) => {
        const range = listRanges.get(f.key);
        if (!range) return;
        row.getCell(idx + 1).dataValidation = {
          type: "list",
          allowBlank: !f.required,
          formulae: [range],
          showErrorMessage: true,
          error: t("excelChoose"),
        };
      });
    }
  };

  for (let r = 4; r <= lastRow; r++) {
    const row = ws.getRow(r);
    row.height = 24;
    const record = records[r - 4];
    allFields.forEach((f, idx) => {
      const c = idx + 1;
      const cell = row.getCell(c);
      if (record) {
        const raw = displayValue(f, record);
        cell.value = f.choices ? choiceLabel(raw) : raw;
      } else if (r === 4) {
        cell.value = "";
      }
      cell.font = {
        name: "Aptos",
        size: 10,
        color: { argb: ink },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          f.key === "floor" ||
          f.key === "capacity" ||
          f.key === "rent" ||
          f.key === "defaultDeposit" ||
          f.key === "areaSqm" ||
          f.key === "bedCount" ||
          f.key === "bathroomCount" ||
          f.key.endsWith("Reading") ||
          f.key.endsWith("Override")
            ? "right"
            : "left",
        indent: 1,
        wrapText: false,
      };
      cell.numFmt = "@";
      cell.border = {
        top: borderThin,
        bottom: borderThin,
        left: borderThin,
        right: borderThin,
      };
    });
  }
  if (!deferLists) applyValidations();
  return { fields: allFields, apply: applyValidations };
}

function addRoomFormSheet(
  book: Workbook,
  t: Translate,
  source?: Extract<FormDataSource, { sheet: "Room" }>,
  sheetName = "Room Form",
) {
  const allFields = sections("Room").flatMap(([, fields]) => fields);
  const byKey = new Map(allFields.map((f) => [f.key, f]));
  const val = (key: string) => {
    const f = byKey.get(key);
    if (!f) return "";
    const raw = source ? displayValue(f, source) : "";
    return f.choices ? localizedChoiceLabel(f, raw, t) : raw;
  };
  const requiredFields = allFields.filter((f) => f.required);
  const completedCount = requiredFields.filter(
    (f) => source && displayValue(f, source).trim() !== "",
  ).length;
  const totalRequired = requiredFields.length;

  const ws = book.addWorksheet(sheetName, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.35,
        bottom: 0.35,
        header: 0.15,
        footer: 0.15,
      },
    },
  });

  ws.columns = [
    { width: 24 }, // A: Left label
    { width: 31 }, // B: Left value
    { width: 3 }, // C: Gutter
    { width: 24 }, // D: Right label
    { width: 31 }, // E: Right value
  ];

  // Title banner (rows 1–2)
  ws.getRow(1).height = 28;
  ws.getRow(2).height = 18;
  ws.mergeCells("A1:B1");
  ws.getCell("A1").value = t("roomDetails");
  ws.getCell("A1").font = {
    name: "Aptos",
    size: 14,
    bold: true,
    color: { argb: ink },
  };
  ws.getCell("A1").alignment = { vertical: "middle", indent: 1 };

  const unit = source?.values.unit?.trim() ?? "";
  if (unit) {
    ws.getCell("D1").value = unit;
    ws.getCell("D1").font = {
      name: "Consolas",
      size: 10,
      bold: true,
      color: { argb: ink },
    };
    ws.getCell("D1").fill = fill(codeBg);
    ws.getCell("D1").border = {
      top: formNavy,
      bottom: formNavy,
      left: formNavy,
      right: formNavy,
    };
    ws.getCell("D1").alignment = {
      vertical: "middle",
      horizontal: "center",
    };
  }

  ws.getCell("E1").value =
    `${completedCount} / ${totalRequired} ${t("excelRequired")}`;
  ws.getCell("E1").font = {
    name: "Aptos",
    size: 9,
    bold: true,
    color: { argb: ink },
  };
  ws.getCell("E1").fill = fill(paper);
  ws.getCell("E1").border = {
    top: formNavy,
    bottom: formNavy,
    left: formNavy,
    right: formNavy,
  };
  ws.getCell("E1").alignment = {
    vertical: "middle",
    horizontal: "center",
  };

  for (let c = 1; c <= 5; c++) {
    const r1 = ws.getCell(1, c);
    if (c <= 3 || (c === 4 && !unit)) {
      r1.fill = fill(lightBlue);
    }
    const r2 = ws.getCell(2, c);
    r2.fill = fill(lightBlue);
    r2.border = { bottom: formNavy };
  }
  ws.mergeCells("A2:E2");
  ws.getCell("A2").value = t("excelInstructions");
  ws.getCell("A2").font = {
    name: "Aptos",
    size: 9,
    color: { argb: mutedSlate },
  };
  ws.getCell("A2").alignment = { vertical: "middle", indent: 1 };

  ws.getRow(3).height = 8;

  const drawSectionHeader = (
    rowNum: number,
    startCol: number,
    endCol: number,
    title: string,
  ) => {
    if (endCol > startCol) ws.mergeCells(rowNum, startCol, rowNum, endCol);
    const cell = ws.getCell(rowNum, startCol);
    cell.value = title;
    cell.font = {
      name: "Aptos",
      size: 10,
      bold: true,
      color: { argb: navy },
    };
    cell.alignment = { vertical: "middle", indent: 1 };
    for (let c = startCol; c <= endCol; c++) {
      const cc = ws.getCell(rowNum, c);
      cc.fill = fill(navySoft);
      cc.border = {
        top: formNavy,
        bottom: formNavy,
        left: c === startCol ? formNavy : undefined,
        right: c === endCol ? formNavy : undefined,
      };
    }
    ws.getRow(rowNum).height = Math.max(ws.getRow(rowNum).height ?? 0, 21);
  };

  const drawFieldRow = (
    rowNum: number,
    side: "left" | "right",
    fieldKey: string,
    isLast = false,
  ) => {
    const f = byKey.get(fieldKey);
    if (!f) return;
    const req = f.required ?? false;
    const raw = val(fieldKey);
    const missing = req && source !== undefined && raw.trim() === "";
    const labelText = t(f.label) + (req ? " *" : "");
    const valueText = missing ? t("excelRequired") + "..." : raw;

    const lCol = side === "left" ? 1 : 4;
    const vCol = side === "left" ? 2 : 5;

    const lCell = ws.getCell(rowNum, lCol);
    lCell.value = labelText;
    lCell.font = {
      name: "Aptos",
      size: 9,
      bold: req,
      color: { argb: ink },
    };
    lCell.alignment = { vertical: "middle", indent: 1, wrapText: true };
    lCell.fill = fill(labelBg);
    lCell.border = {
      top: formThin,
      bottom: isLast ? formNavy : formThin,
      left: formNavy,
      right: formThin,
    };

    const vCell = ws.getCell(rowNum, vCol);
    vCell.value = valueText;
    vCell.font = {
      name: "Aptos",
      size: 9,
      italic: missing,
      color: { argb: missing ? reqMissingText : ink },
    };
    vCell.alignment = {
      vertical: "middle",
      indent: 1,
      wrapText: true,
    };
    vCell.numFmt = "@";
    vCell.fill = fill(missing ? reqMissingBg : paper);
    vCell.border = {
      top: formThin,
      bottom: isLast ? formNavy : formThin,
      left: formThin,
      right: formNavy,
    };

    ws.getRow(rowNum).height = Math.max(
      ws.getRow(rowNum).height ?? 0,
      (fieldKey === "notes" || fieldKey === "galleryImages") &&
        valueText.length > 35
        ? 36
        : 21,
    );
  };

  let leftRow = 4;
  const leftSections: Array<[string, string[]]> = [
    [
      "1. " + t("roomDetails"),
      [
        "propertyId",
        "unit",
        "floor",
        "roomTypeId",
        "capacity",
        "currency",
        "rent",
        "defaultDeposit",
        "status",
      ],
    ],
    [
      "2. " + t("roomPhysical"),
      [
        "areaSqm",
        "bedCount",
        "bathroomCount",
        "hasBalcony",
        "hasKitchen",
        "furnishingStatus",
        "notes",
      ],
    ],
  ];
  for (const [title, keys] of leftSections) {
    drawSectionHeader(leftRow++, 1, 2, title);
    keys.forEach((key, idx) =>
      drawFieldRow(leftRow++, "left", key, idx === keys.length - 1),
    );
    ws.getRow(leftRow).height = Math.max(ws.getRow(leftRow).height ?? 0, 8);
    leftRow++;
  }

  let rightRow = 4;
  const rightSections: Array<[string, string[]]> = [
    [
      "3. " + t("roomMeters"),
      [
        "electricityMeter",
        "lastElectricReading",
        "waterMeter",
        "lastWaterReading",
        "lastMeterReadingDate",
      ],
    ],
    [
      "4. " + t("roomOverrides"),
      [
        "electricityRateOverride",
        "waterRateOverride",
        "trashFeeOverride",
        "wifiFeeOverride",
      ],
    ],
    ["5. " + t("roomMedia"), ["coverImageUrl", "galleryImages"]],
  ];
  for (const [title, keys] of rightSections) {
    drawSectionHeader(rightRow++, 4, 5, title);
    keys.forEach((key, idx) =>
      drawFieldRow(rightRow++, "right", key, idx === keys.length - 1),
    );
    ws.getRow(rightRow).height = Math.max(ws.getRow(rightRow).height ?? 0, 8);
    rightRow++;
  }

  const sigTop = Math.max(leftRow, rightRow) + 1;
  ws.getRow(sigTop - 1).height = 10;
  ws.getRow(sigTop).height = 22;
  ws.getRow(sigTop + 1).height = 22;
  ws.getRow(sigTop + 2).height = 20;

  const year = new Date().getFullYear();
  const propertyName = source ? val("propertyId") : "";
  const drawSigBox = (
    startCol: number,
    endCol: number,
    heading: string,
    signer: string,
  ) => {
    ws.mergeCells(sigTop, startCol, sigTop, endCol);
    ws.mergeCells(sigTop + 1, startCol, sigTop + 1, endCol);
    ws.mergeCells(sigTop + 2, startCol, sigTop + 2, endCol);

    const hCell = ws.getCell(sigTop, startCol);
    hCell.value = heading;
    hCell.font = {
      name: "Aptos",
      size: 9,
      bold: true,
      color: { argb: navy },
    };
    hCell.alignment = { vertical: "middle", indent: 1 };

    const lineCell = ws.getCell(sigTop + 1, startCol);
    lineCell.value = "";
    lineCell.alignment = { vertical: "bottom" };

    const fCell = ws.getCell(sigTop + 2, startCol);
    fCell.value = `${signer}          Date: ___ / ___ / ${year}`;
    fCell.font = {
      name: "Aptos",
      size: 9,
      color: { argb: mutedSlate },
    };
    fCell.alignment = { vertical: "middle", indent: 1 };

    for (let r = sigTop; r <= sigTop + 2; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const cc = ws.getCell(r, c);
        cc.fill = fill(signBg);
        cc.border = {
          top: r === sigTop ? formDashed : undefined,
          bottom:
            r === sigTop + 2
              ? formDashed
              : r === sigTop + 1
                ? formThin
                : undefined,
          left: c === startCol ? formDashed : undefined,
          right: c === endCol ? formDashed : undefined,
        };
      }
    }
  };

  drawSigBox(
    1,
    2,
    t("regProperty") + " — Signature",
    propertyName ? `Property: ${propertyName}` : "Property: ________________",
  );
  drawSigBox(4, 5, "Verified By — Admin / Manager", "Admin / Manager");

  ws.pageSetup.printArea = `A1:E${sigTop + 2}`;
}

function addRoomsSummarySheet(
  book: Workbook,
  t: Translate,
  rows: readonly {
    unit: string;
    property?: string | null;
    type?: string | null;
    floor?: number | null;
    capacity?: number | null;
    status: string;
    tenant?: string;
    rentMinor: string;
    currency: string;
  }[],
) {
  const sheet = book.addWorksheet("Rooms", {
    views: [{ state: "frozen", ySplit: 1, xSplit: 1 }],
  });
  const keys = [
    "roomNumber",
    "regProperty",
    "roomType",
    "roomFloor",
    "roomCapacity",
    "status",
    "tenant",
    "roomRate",
    "currency",
  ];
  const widths = [16, 28, 22, 12, 12, 18, 26, 16, 12];
  sheet.columns = keys.map((key, index) => ({
    header: t(key),
    width: widths[index],
  }));
  const header = sheet.getRow(1);
  header.height = 30;
  header.eachCell((cell) => {
    cell.fill = fill(lightBlue);
    cell.font = { name: "Aptos", bold: true, color: { argb: ink } };
    cell.alignment = { vertical: "middle", indent: 1 };
    cell.border = {
      top: formNavy,
      bottom: formNavy,
      right: formNavy,
    };
  });
  for (const room of rows) {
    const minor = Number(room.rentMinor || 0);
    const rent =
      room.currency === "USD" ? (minor / 100).toFixed(2) : String(minor);
    const row = sheet.addRow([
      room.unit,
      room.property ?? "",
      room.type ?? "",
      room.floor ?? "",
      room.capacity ?? "",
      t(room.status),
      room.tenant ?? "",
      rent,
      room.currency,
    ]);
    row.height = 24;
    row.eachCell((cell, colNumber) => {
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 6 ? "center" : colNumber === 8 ? "right" : "left",
        wrapText: true,
        indent: 1,
      };
      cell.font = { name: "Aptos", size: 10, color: { argb: ink } };
      cell.border = {
        top: formThin,
        bottom: formThin,
        left: formThin,
        right: formThin,
      };
      if (row.number % 2 === 0) cell.fill = fill(labelBg);
    });
  }
  sheet.autoFilter = "A1:I" + sheet.rowCount;
}

export async function exportRooms(
  t: Translate,
  rows: Parameters<typeof addRoomsSummarySheet>[2],
) {
  const book = new Workbook();
  addRoomsSummarySheet(book, t, rows);
  addRoomFormSheet(book, t);
  addRoomImportSheet(book, t);
  applyWorkbookFont(book, t);
  return book.xlsx.writeBuffer();
}

export async function exportRoomForms(
  t: Translate,
  rows: Parameters<typeof addRoomsSummarySheet>[2],
  records: Extract<FormDataSource, { sheet: "Room" }>[],
) {
  const book = new Workbook();
  addRoomsSummarySheet(book, t, rows);
  const roomImport = addRoomImportSheet(book, t, records, "Room Import", true);
  const used = new Set(["rooms", "room import", "lists"]);
  if (records.length) {
    for (const record of records) {
      const label = record.values.unit?.trim() || "Room";
      const sheetName = uniqueFormSheetName(
        label,
        used,
        "Room - ",
        "Room Form",
      );
      addRoomFormSheet(book, t, record, sheetName);
    }
  } else {
    addRoomFormSheet(book, t);
  }
  const listRanges = addListsSheet(book, roomImport.fields, t);
  roomImport.apply(listRanges);
  applyWorkbookFont(book, t);
  return book.xlsx.writeBuffer();
}

export async function exportRoomTemplate(t: Translate) {
  const book = new Workbook();
  addRoomFormSheet(book, t);
  addRoomImportSheet(book, t);
  applyWorkbookFont(book, t);
  return book.xlsx.writeBuffer();
}

export async function exportPropertyTemplate(t: Translate) {
  const book = new Workbook();
  addPropertyFormSheet(book, t);
  addPropertyImportSheet(book, t);
  applyWorkbookFont(book, t);
  return book.xlsx.writeBuffer();
}

export async function exportWorkbook(t: Translate, source?: FormDataSource) {
  const book = new Workbook();
  if (source?.sheet === "Property") {
    addPropertyFormSheet(book, t, source);
    addPropertyImportSheet(book, t, source);
  } else if (source?.sheet === "Room") {
    addRoomFormSheet(book, t, source);
    addRoomImportSheet(book, t, source);
  } else {
    addPropertyFormSheet(book, t);
    const applyPropertyLists = addPropertyImportSheet(book, t, undefined, true);
    addRoomFormSheet(book, t);
    const roomImport = addRoomImportSheet(
      book,
      t,
      undefined,
      "Room Import",
      true,
    );
    const propertyFields = sections("Property", true).flatMap(
      ([, fields]) => fields,
    );
    const listRanges = addListsSheet(
      book,
      [...propertyFields, ...roomImport.fields],
      t,
    );
    applyPropertyLists(listRanges);
    roomImport.apply(listRanges);
  }
  applyWorkbookFont(book, t);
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

function parseCellChoice(field: Field, raw: string, t?: Translate) {
  if (isFlag(field)) {
    const yesLocal =
      t && t("roomYes") !== "roomYes" ? t("roomYes").toLowerCase() : "";
    const noLocal =
      t && t("roomNo") !== "roomNo" ? t("roomNo").toLowerCase() : "";
    const lower = raw.toLowerCase();
    if (/^(yes|true|1)$/i.test(raw) || (yesLocal && lower === yesLocal))
      return true;
    if (/^(no|false|0|)$/i.test(raw) || (noLocal && lower === noLocal))
      return false;
    throw new ExcelError(field.label);
  }
  const lower = raw.toLowerCase();
  return (
    field.choices?.find(
      (option) =>
        choiceLabel(option).toLowerCase() === lower ||
        localizedChoiceLabel(field, option, t).toLowerCase() === lower,
    ) ?? raw
  );
}

function readFields(ws: Worksheet, fields: Field[], t?: Translate) {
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
    if (!cell && field.added) {
      result[field.key] = "";
      continue;
    }
    if (!cell) throw new ExcelError("excelInvalid");
    result[field.key] = parseCellChoice(field, textValue(cell, field.key), t);
  }
  return result;
}
function readHorizontalFields(
  ws: Worksheet,
  fields: Field[],
  requiredKey = "name",
  t?: Translate,
) {
  const keyRow = ws.getRow(3);
  const dataRow = ws.getRow(4);
  const cells = new Map<string, Cell>();
  keyRow.eachCell((cell, colNumber) => {
    const key = cell.value;
    if (typeof key !== "string") return;
    const trimmed = key.trim();
    if (!trimmed) return;
    if (cells.has(trimmed)) throw new ExcelError("excelInvalid");
    cells.set(trimmed, dataRow.getCell(colNumber));
  });
  if (!cells.has(requiredKey)) throw new ExcelError("excelInvalid");
  const result: Record<string, string | boolean> = {};
  for (const field of fields) {
    const cell = cells.get(field.key);
    if (!cell && field.added) {
      result[field.key] = "";
      continue;
    }
    if (!cell) throw new ExcelError("excelInvalid");
    result[field.key] = parseCellChoice(field, textValue(cell, field.key), t);
  }
  return result;
}
export async function importWorkbook(
  bytes: ArrayBuffer,
  source:
    | { sheet: "Property"; canBill: boolean }
    | { sheet: "Room"; options: RoomFormOptions },
  t?: Translate,
) {
  if (bytes.byteLength > 2_000_000) throw new ExcelError("excelInvalid");
  const book = new Workbook();
  await book.xlsx.load(bytes, {
    ignoreNodes: ["drawing", "picture", "extLst"],
  });
  const importWs =
    source.sheet === "Property"
      ? book.getWorksheet("Import")
      : book.getWorksheet("Room Import");
  const ws = importWs ?? book.getWorksheet(source.sheet);
  if (!ws) throw new ExcelError("excelInvalid");
  const fields = sections(
    source.sheet,
    source.sheet !== "Property" || source.canBill,
  ).flatMap(([, rows]) => rows);
  const data = importWs
    ? readHorizontalFields(
        importWs,
        fields,
        source.sheet === "Property" ? "name" : "unit",
        t,
      )
    : readFields(ws, fields, t);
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
