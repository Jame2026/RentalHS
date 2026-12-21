import { test, expect } from "../setup/browser";
import km from "../../messages/km/deposits.json";

test("deposits list filters through the URL and keeps card totals", async ({
  page,
}) => {
  await page.goto("/en/dashboard", { waitUntil: "networkidle" });
  const item = page
    .getByRole("navigation")
    .getByRole("link", { name: "Security Deposits" })
    .first();
  await item.click();
  await page.waitForURL("**/en/deposits");
  await expect(item).toHaveAttribute("aria-current", "page");
  const cards = page.getByRole("region", { name: "Deposit totals" });
  const before = await cards.innerText();
  expect(before).toContain("$65.00");
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(11);

  await page.getByRole("button", { name: "Next" }).click();
  await page.waitForURL("**/en/deposits?page=2");
  await expect(rows).toHaveCount(3);

  await page
    .getByRole("combobox", { name: "Status" })
    .selectOption("partially_settled");
  await page.getByRole("button", { name: "Filter" }).click();
  await page.waitForURL("**/en/deposits?status=partially_settled");
  await expect(rows).toHaveCount(3);
  expect(await cards.innerText()).toBe(before);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue(
    "partially_settled",
  );

  await page
    .getByRole("searchbox", { name: "Search tenant..." })
    .fill("nobody");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(
    page.getByText("No deposit matches these filters."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await page.waitForURL("**/en/deposits");
  await expect(rows).toHaveCount(11);

  // A settled deposit offers only View.
  const settled = rows.filter({ hasText: "Sam Lee" });
  await expect(settled.getByRole("button")).toHaveCount(1);
});

test("settlements are checked and confirmed", async ({ page }) => {
  await page.goto("/en/deposits", { waitUntil: "networkidle" });
  const row = page.getByRole("row").filter({ hasText: "A-101" });
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Amount (USD)");

  // The amount is limited by the invoice, then by the deposit.
  await row.getByRole("button", { name: /^Apply to bill/ }).click();
  await expect(dialog.getByText("$320.00")).toBeVisible();
  await expect(amount).toHaveValue("120.00");
  await amount.fill("120.01");
  await dialog.getByRole("button", { name: "Review" }).click();
  await expect(amount).toHaveAccessibleDescription("Enter $120.00 or less.");
  await dialog.getByLabel("Unpaid invoice").selectOption({ index: 1 });
  await expect(amount).toHaveValue("320.00");
  await dialog.getByRole("button", { name: "Review" }).click();
  await expect(dialog.getByText(/INV-202612-00011/)).toBeVisible();
  await expect(dialog.getByText("$0.00")).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("Demo: the form is valid. Nothing was saved."),
  ).toBeVisible();

  await row.getByRole("button", { name: /^Forfeit/ }).click();
  await amount.fill("320.01");
  await dialog.getByRole("button", { name: "Review" }).click();
  await expect(amount).toHaveAccessibleDescription("Enter $320.00 or less.");
  await expect(dialog.getByLabel("Reason")).toHaveAccessibleDescription(
    "Enter a reason.",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Reversal starts from the history and needs a reason.
  const partly = page.getByRole("row").filter({ hasText: "A-102" });
  await partly.getByRole("button", { name: /^View/ }).click();
  await expect(dialog.getByText(/INV-202611-00008/)).toBeVisible();
  await dialog.getByRole("button", { name: /^Reverse/ }).click();
  await dialog.getByRole("button", { name: "Reverse transaction" }).click();
  await expect(dialog.getByText("Enter a reason.")).toBeVisible();
  await dialog.getByLabel("Reason").fill("Wrong invoice");
  await dialog.getByRole("button", { name: "Reverse transaction" }).click();
  await expect(dialog).toBeHidden();
});

test("Khmer deposits fit a phone and record in riel", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/km/deposits", { waitUntil: "networkidle" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: km.depRecord }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: km.depSave }).click();
  await expect(dialog.getByText(km.depContractRequired)).toBeVisible();
  await dialog.getByLabel(km.depContract).selectOption("sample-contract-6");
  await dialog.getByLabel(km.depColAmount + " (KHR)").fill("៤៨០០០០");
  await dialog.getByRole("button", { name: km.depSave }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(km.depDemoSaved)).toBeVisible();
});
