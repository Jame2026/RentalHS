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
  await expect(
    page.getByRole("link", { name: "Assets", exact: true }),
  ).toHaveAttribute("aria-current", "page");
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

test("manage storage suggestions and keep them separate from suppliers", async ({
  page,
}) => {
  await page.goto("/en/settings/inventory");
  await page.getByRole("link", { name: "Field options" }).click();
  await page.getByRole("button", { name: "Add option" }).click();
  const added = page.getByRole("textbox", { name: "Storage location 3" });
  await added.fill("Warehouse B");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page.reload();
  await expect(added).toHaveValue("Warehouse B");
  await added.fill("main STORE");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Use unique/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Form field").selectOption("suppliers");
  await expect(added).toHaveCount(0);
  await page.getByLabel("Form field").selectOption("locations");
  await page
    .getByRole("button", { name: "Remove", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: /Storage location/ }),
  ).toHaveCount(2);
});
