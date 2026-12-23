import { test, expect } from "../setup/browser";
test("add a room, assign, edit and vacate it from the rooms page", async ({
  page,
}) => {
  // The rooms page hosts unit management; "/" now opens the Khmer overview.
  await page.goto("/en/rooms");
  await page.getByText(/Demo ·/).waitFor();
  await page.getByRole("button", { name: "Add room" }).click();
  await page.locator('[name="unit"]').fill("D-401");
  await page.locator('[name="rent"]').fill("280");
  await page.getByLabel("Type").selectOption({ label: "Studio" });
  await page.getByLabel("Most people allowed").fill("2");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByText("D-401").waitFor();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Details D-401");
  await click("Add tenant");
  await page.locator('[name="tenant"]').fill("Demo tenant");
  await click("Save");
  await page.getByText("Demo tenant").waitFor();
  await click("Details D-401");
  await click("Edit tenant");
  await page.locator('[name="tenant"]').fill("Updated tenant");
  await click("Save");
  await page.getByText("Updated tenant").waitFor();
  await click("Details D-401");
  await click("Remove tenant");
  await click("Remove tenant");
  await page
    .getByRole("row")
    .filter({ hasText: "D-401" })
    .getByText("Available")
    .waitFor();
  await page.getByRole("combobox").selectOption("occupied");
  await expect(page.getByText("D-401")).toHaveCount(0);
});
test("tenant pages support assignment, editing, removal and locale changes", async ({
  page,
}) => {
  await page.goto("/en/dashboard");
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first().click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await link("Tenants");
  await link("Add tenant");
  await page.locator('[name="name"]').fill("Route Test");
  await page.getByLabel("Phone number").fill("012 345 678");
  await page.getByLabel("Room", { exact: true }).selectOption("3");
  await button("Review tenant");
  await button("Create tenant");
  await page.waitForURL("**/en/tenants/3");
  await page.getByText("Route Test").waitFor();
  await link("Edit tenant");
  await page.locator('[name="name"]').fill("");
  await page.getByLabel("Phone number").fill("12");
  await button("Save");
  await page.getByText("Enter the tenant's name.").waitFor();
  await page.getByText("Enter a phone number of 8 to 20 characters.").waitFor();
  await page.locator('[name="name"]').fill("Edited Test");
  await page.getByLabel("Phone number").fill("012 345 678");
  await button("Save");
  await page.getByText("Edited Test").waitFor();
  await button("Remove tenant");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove tenant" })
    .click();
  await page.waitForURL("**/en/tenants");
  await page.getByText("Sok Dara").waitFor();
  await page.goto("/km/tenants/1");
  await page.locator('html[lang="km"]').waitFor();
  await page.getByText("Sok Dara").waitFor();
  await button("English");
  await page.waitForURL("**/en/tenants/1");
  await page.locator('html[lang="en"]').waitFor();
});
test("tenant list and details open the account ledger", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/tenants");
  const ledger = page.getByRole("link", { name: "Account ledger" });
  await expect(ledger).toHaveCount(1);
  await ledger.click();
  await page.waitForURL("**/en/tenants/sample-tenant/ledger");
  await expect(
    page.getByRole("heading", { name: "Tenant Account Ledger" }),
  ).toBeVisible();
  await page.goto("/km/tenants/1");
  await page.getByRole("link", { name: "បញ្ជីគណនី" }).click();
  await page.waitForURL("**/km/tenants/sample-tenant/ledger");
});
