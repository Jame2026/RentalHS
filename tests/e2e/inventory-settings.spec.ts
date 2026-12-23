import { test, expect } from "../setup/browser";

test("inventory settings keep stock and asset forms separate", async ({
  page,
}) => {
  await page.goto("/en/settings");
  await page.getByRole("link", { name: "Inventory settings" }).click();
  await page.getByRole("button", { name: "Create form" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Form name").fill("Quick supply");
  await expect(dialog.getByLabel("Item name")).toBeDisabled();
  await dialog.locator("label").filter({ hasText: "Brand" }).click();
  await expect(dialog.getByLabel("Brand")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Save form" }).click();
  const entry = page.getByRole("listitem").filter({ hasText: "Quick supply" });
  await expect(entry).toBeVisible();
  await page.getByRole("link", { name: "Assets", exact: true }).click();
  await page.getByRole("button", { name: "Edit form" }).click();
  await expect(dialog.getByLabel("Serial number")).toBeChecked();
  await expect(dialog.getByLabel("Asset name")).toBeDisabled();
  await expect(entry).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/km/settings/inventory");
  await expect(entry).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
