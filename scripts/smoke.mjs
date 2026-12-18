import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.APP_URL || "http://localhost:3000");
  await page.getByText(/Demo ·/).waitFor();
  const api = new URL("/api/", page.url());
  const denied = await page.request.post(new URL("rentals", api).href, {
    data: {},
  });
  assert.equal(denied.status(), 403);
  const patch = await page.request.patch(new URL("rentals/1", api).href, {
    data: {},
  });
  assert.equal(patch.status(), 403);
  const invalid = await page.request.post(new URL("invoice", api).href, {
    data: {},
  });
  assert.equal(invalid.status(), 400);
  const unsupported = await page.request.post(new URL("invoice", api).href, {
    data: "text",
  });
  assert.equal(unsupported.status(), 415);
  await page.getByRole("button", { name: "Add unit" }).click();
  await page.locator('[name="unit"]').fill("C-301");
  await page.locator('[name="rent"]').fill("280");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByText("C-301").waitFor();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Details C-301");
  await click("Add tenant");
  await page.locator('[name="tenant"]').fill("Demo tenant");
  await click("Save");
  await page.getByText("Demo tenant").waitFor();
  await click("Details C-301");
  await click("Edit tenant");
  await page.locator('[name="tenant"]').fill("Updated tenant");
  await click("Save");
  await page.getByText("Updated tenant").waitFor();
  await click("Details C-301");
  await click("Remove tenant");
  await click("Remove tenant");
  await page
    .getByRole("row")
    .filter({ hasText: "C-301" })
    .getByText("Vacant")
    .waitFor();
  await page.getByRole("combobox").selectOption("occupied");
  assert.equal(await page.getByText("C-301").count(), 0);
  await click("Dark mode");
  await page.locator("html[data-theme=dark]").waitFor();
  await page.getByRole("button", { name: "ខ្មែរ" }).click();
  await page.locator("html[lang=km]").waitFor();
  const download = page.waitForEvent("download");
  await page.getByText("PDF").first().click();
  const file = await download;
  assert.equal(await file.failure(), null);
  const bytes = await (
    await import("node:fs/promises")
  ).readFile(await file.path());
  assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
  assert.deepEqual(errors, []);
  console.log("Demo unit creation, Khmer switch and PDF download passed");
} finally {
  await browser.close();
}
