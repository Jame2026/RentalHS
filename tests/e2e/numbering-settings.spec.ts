import { expect, test } from "playwright/test";

test("document numbering checks fields and previews the next number", async ({
  page,
}) => {
  await page.goto("/en/settings", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Document numbering" }).click();
  await page.waitForURL("**/en/settings/numbering");
  const tenants = page.getByRole("row", { name: /^Tenants/ });
  await expect(tenants.getByRole("status")).toHaveText(/^TN-\d{4}-0013$/);

  await tenants.getByLabel("Prefix").fill("abc");
  await tenants.getByLabel("Number of digits").selectOption("6");
  await tenants.getByLabel("Next number").fill("500");
  await expect(tenants.getByRole("status")).toHaveText(/^ABC-\d{4}-000500$/);

  await tenants.getByLabel("Next number").fill("5");
  await expect(tenants.getByText("Enter 13 or higher.")).toBeVisible();
  await tenants.getByLabel("Prefix").fill("INV");
  await tenants.getByLabel("Next number").fill("13");
  await expect(
    tenants.getByText("Another type already uses this prefix."),
  ).toBeVisible();
  // The demo saves nothing.
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
});

test("document numbering fits a phone in Khmer", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/km/settings/numbering", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: "លេខរៀងឯកសារ" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
