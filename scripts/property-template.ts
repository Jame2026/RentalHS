import ExcelJS from "exceljs";
import {
  settingsFields,
  settingsSections,
  lists,
  displayOption,
} from "../src/shared/schemas/property-settings";

const book = new ExcelJS.Workbook();
const sheet = book.addWorksheet("Property", {
  views: [{ showGridLines: false, state: "frozen", ySplit: 2 }],
  pageSetup: {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
  },
});
const mapping = book.addWorksheet("Mapping");
const options = book.addWorksheet("Lists");
function style(cell: ExcelJS.Cell, bg: string, color = "1E3A5F", bold = false) {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF" + bg },
  };
  cell.font = {
    name: "Kantumruy Pro",
    size: 11,
    bold,
    color: { argb: "FF" + color },
  };
  cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
  cell.worksheet.getRow(Number(cell.row)).height = 34;
}
for (const [ws, widths] of [
  [sheet, [42, 28, 3, 42, 28, 36, 21]],
  [mapping, [34, 18, 58, 18]],
  [options, [25, 25, 25, 25, 25]],
] as const) {
  widths.forEach((width, i) => (ws.getColumn(i + 1).width = width));
}
mapping.addRow(["Machine Key", "Cell Ref", "Label", "Required"]);
const ranges = new Map<string, string>();
Object.entries(lists).forEach(([key, items], i) => {
  const col = options.getColumn(i + 1);
  col.values = [key, ...items.map(displayOption)];
  const range = "values_" + key.replace(".", "_");
  book.definedNames.add(
    "Lists!$" + col.letter + "$2:$" + col.letter + "$" + (items.length + 1),
    range,
  );
  ranges.set(key, range);
});
function heading(ref: string, text: string) {
  sheet.mergeCells(ref);
  const c = sheet.getCell(ref.split(":")[0]);
  c.value = text;
  style(c, "1E3A5F", "FFFFFF", true);
}
heading("A1:E1", "RHMS    /    ការកំណត់អចលនទ្រព្យ    •    Property Settings");
sheet.getCell("A2").value = "* តម្រូវឱ្យបំពេញ / Required";
style(sheet.getCell("A2"), "EEF2F6");
style(sheet.getCell("B2"), "ECFDF5");
heading(
  "D2:G2",
  "អត្រាថ្មីសម្រាប់វិក្កយបត្រថ្មី / New defaults apply to future invoices",
);
let row = 2;
const required: string[] = [];
for (let n = 0; n < settingsSections.length; n++) {
  if (n === 4) row = 2;
  const left = n <= 3;
  if (n)
    heading(
      (left ? "A" : "D") + ++row + ":" + (left ? "B" : "G") + row,
      n + "    " + settingsSections[n],
    );
  settingsFields
    .filter((f) => f.section === n)
    .forEach((f, i) => {
      const second = n === 7 && i % 2;
      if (n && !second) row++;
      const r = n ? row : 1;
      const col = !n || second ? 6 : left ? 1 : 4;
      if (n > 3 && n !== 7) sheet.mergeCells(r, 5, r, 7);
      const title = sheet.getCell(r, col),
        cell = sheet.getCell(r, col + 1);
      title.value = f.label;
      style(title, "EEF2F6");
      cell.value = f.initial ? displayOption(f.initial) : null;
      style(cell, "F8FAFC");
      cell.numFmt = "@";
      if (f.choices)
        cell.dataValidation = {
          type: "list",
          allowBlank: !f.required,
          formulae: [ranges.get(f.flag ? "flag" : f.key)!],
          showErrorMessage: true,
          error: "Select a listed value",
        };
      mapping.addRow([f.key, cell.address, f.label, f.required ? "Yes" : "No"]);
      if (f.required) required.push(cell.address);
      if (f.required || f.flag)
        sheet.addConditionalFormatting({
          ref: cell.address,
          rules: [
            {
              type: "expression",
              priority: mapping.rowCount,
              formulae: [cell.address + (f.flag ? '="Yes"' : '=""')],
              style: {
                fill: {
                  type: "pattern",
                  pattern: "solid",
                  bgColor: { argb: f.flag ? "FFECFDF5" : "FFFFFBEB" },
                },
              },
            },
          ],
        });
    });
}
sheet.getCell("B2").value = {
  formula: "COUNTA(" + required.join(",") + ')&" / 15 Required"',
};
for (const ws of [mapping, options])
  ws.eachRow((r, i) =>
    r.eachCell((c) =>
      style(
        c,
        i === 1 ? "1E3A5F" : i % 2 ? "F8FAFC" : "EEF2F6",
        i === 1 ? "FFFFFF" : "1E3A5F",
        i === 1,
      ),
    ),
  );
book.xlsx.writeFile("docs/templates/RHMS-Property-v4.xlsx");
