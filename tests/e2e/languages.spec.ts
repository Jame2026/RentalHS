import { test, expect } from "../setup/browser";

const pages = [
  "dashboard",
  "properties",
  "properties/demo",
  "rooms",
  "inventory",
  "tenants",
  "tenants/create",
  "tenants/sample-tenant/ledger",
  "room-assignments",
  "room-assignments/history",
  "contracts",
  "meter-readings?period=2026-11",
  "billing?period=2026-11",
  "invoices",
  "invoices/sample-invoice-1",
  "payments",
  "deposits",
  "expenses",
  "reports",
  "notifications",
  "users",
  "activity-logs",
  "settings",
  "settings/properties",
  "settings/inventory",
  "settings/numbering",
  "settings/exchange-rate",
  "login",
  "forgot-password",
];
// A missing message is shown as its key, such as "mtrSubtitle".
const key = /\b[a-z]{2,}[A-Z][a-zA-Z]*(?:_\w+)?\b/g;
const units = ["kWh"];

for (const lang of ["en", "km"])
  test(`every page is translated (${lang})`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("console", (entry) => {
      if (
        entry.type() === "error" &&
        /MISSING_MESSAGE|INVALID_MESSAGE|FORMATTING_ERROR/.test(entry.text())
      )
        errors.push(entry.text().slice(0, 200));
    });
    for (const path of pages) {
      const response = await page.goto(`/${lang}/${path}`);
      expect(response?.status(), path).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const text = await page.locator("body").innerText();
      expect(
        (text.match(key) ?? []).filter((word) => !units.includes(word)),
        path,
      ).toEqual([]);
      if (lang === "km") {
        const heading = await page.locator("h1").first().innerText();
        // Names and invoice numbers are the only headings without Khmer.
        if (!path.startsWith("invoices/"))
          expect(heading, path).toMatch(/[\u1780-\u17ff]/);
      }
    }
    expect(errors).toEqual([]);
  });
