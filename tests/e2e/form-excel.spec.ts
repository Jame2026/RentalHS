import { test, expect } from "../setup/browser";
import type { Page } from "playwright/test";
import { Workbook } from "exceljs";
async function download(page: Page, label: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: label }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  return file;
}
test("download template and reimport the current property before saving", async ({
  page,
}, info) => {
  await page.goto("/en/properties/demo");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Export XLSX" }).click();
  const template = await download(page, "Download template");
  await template.saveAs(info.outputPath(template.suggestedFilename()));
  await dialog.getByRole("button", { name: "Export XLSX" }).click();
  const file = await download(page, "Export XLSX");
  const name = dialog.locator('[name="name"]');
  const original = await name.inputValue();
  await name.fill("Unsaved change");
  const path = info.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  await dialog.locator('input[type="file"]').setInputFiles(path);
  await expect(dialog.getByText(/Imported\./)).toBeVisible();
  await expect(name).toHaveValue(original);
  await expect(dialog.locator('[name="billing.accountNumber"]')).toHaveValue(
    "000 123 456",
  );
  await page.goto("/en/properties");
  await page.getByRole("button", { name: "Export XLSX" }).click();
  const listTemplate = await download(page, "Download template");
  const templateBook = new Workbook();
  await templateBook.xlsx.readFile(await listTemplate.path());
  expect(templateBook.getWorksheet("Import")?.getCell("A3").value).toBe("name");
  expect(templateBook.getWorksheet("Import")?.getCell("A4").value).toBe("");
  expect(templateBook.getWorksheet("Lists")).toBeTruthy();
  await page.getByRole("button", { name: "Export XLSX" }).click();
  const formsReport = await download(page, "Properties list");
  const formsBook = new Workbook();
  await formsBook.xlsx.readFile(await formsReport.path());
  expect(formsBook.getWorksheet("Properties")?.getCell("B2").value).toBe(
    original,
  );
  expect(formsBook.getWorksheet("Import")?.getCell("A4").value).toBe(original);
  expect(
    formsBook.worksheets.some((s) => s.name.startsWith("Form - ")),
  ).toBe(true);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Import XLSX" }).click(),
  ]);
  await chooser.setFiles(path);
  await expect(dialog).toHaveAccessibleName("Add property");
  await expect(name).toHaveValue(original);
});
test("room export and import preserve leading zeros and manual deposit on mobile", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto("/en/rooms");
  await page.getByRole("button", { name: "Add room" }).click();
  const dialog = page.getByRole("dialog");
  const field = (name: string) => dialog.locator('[name="' + name + '"]');
  await field("unit").fill("001");
  await field("rent").fill("123");
  await field("defaultDeposit").fill("50");
  const file = await download(page, "Export XLSX");
  const path = info.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  await field("unit").fill("002");
  await field("rent").fill("100");
  await dialog.locator('input[type="file"]').setInputFiles(path);
  await expect(dialog.getByText(/Imported\./)).toBeVisible();
  await expect(field("unit")).toHaveValue("001");
  await expect(field("rent")).toHaveValue("123");
  await expect(field("defaultDeposit")).toHaveValue("50");
  await expect
    .poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    .toBe(true);
});
