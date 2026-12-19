import { test, expect } from "../setup/browser";

test("billing selects, confirms and generates statements", async ({ page }) => {
  await page.goto("/en/billing?period=2026-11");
  await expect(
    page.getByRole("heading", { name: "Generate Monthly Billing" }),
  ).toBeVisible();
  await expect(page.getByText("Billing period: November 2026")).toBeVisible();
  const filters = page.getByRole("group", { name: /Filter contracts/ });
  await expect(
    filters.getByRole("button", { name: "Unbilled 12" }),
  ).toBeVisible();
  // Contracts with missing readings cannot be selected.
  await expect(
    page.getByRole("checkbox", { name: "Select ពេជ្រ ស្រីមុំ" }),
  ).toBeDisabled();

  const generate = page
    .getByRole("button", { name: /Generate \d+ Statement|Select contracts/ })
    .first();
  await expect(generate).toBeDisabled();
  await page.getByRole("checkbox", { name: "Select សុខ ដារ៉ា" }).check();
  await expect(
    page.getByRole("button", { name: "Generate 1 Statement" }).first(),
  ).toBeEnabled();
  await page
    .getByRole("checkbox", { name: "Select all eligible contracts" })
    .check();
  await page
    .getByRole("button", { name: "Generate 12 Statements" })
    .first()
    .click();

  const confirm = page.getByRole("dialog", { name: "Confirm Monthly Billing" });
  await expect(confirm.getByText("Eligible contracts")).toBeVisible();
  await expect(
    confirm.getByText(/Issued invoices must be corrected/),
  ).toBeVisible();
  await confirm.getByRole("button", { name: "Preview Statements" }).click();
  const preview = page.getByRole("dialog", { name: "Statement Preview" });
  // The reference case: $120 rent, $5 internet, 150 kWh and 12 m³ at 4,000៛.
  await expect(preview.getByText("$168.50").first()).toBeVisible();
  await expect(preview.getByText("150 kWh · 150,000៛")).toBeVisible();
  await preview.getByRole("button", { name: "Close" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Monthly Billing" })
    .getByRole("button", { name: "Confirm & Generate" })
    .click();

  const result = page.getByRole("dialog", {
    name: "Billing Generated Successfully",
  });
  await expect(result.getByText("Successfully generated")).toBeVisible();
  await expect(
    result.getByText("Demo result. No invoices were saved."),
  ).toBeVisible();
  await result.getByRole("button", { name: "Close" }).click();
  await expect(
    filters.getByRole("button", { name: "Billed 12" }),
  ).toBeVisible();
  await filters.getByRole("button", { name: "Unbilled 0" }).click();
  await expect(
    page.getByText("Every contract is already billed for this period."),
  ).toBeVisible();
});

test("billing period loads into the URL and overdue penalties need confirmation", async ({
  page,
}) => {
  await page.goto("/km/billing?period=2026-11");
  await expect(
    page.getByRole("heading", { name: "បង្កើតវិក្កយបត្រប្រចាំខែ" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "ខែ" }).selectOption("10");
  await page.getByRole("button", { name: "ផ្ទុក" }).click();
  await expect(page).toHaveURL(/period=2026-10/);
  await expect(page.getByText("រយៈពេលវិក្កយបត្រ៖ តុលា 2026")).toBeVisible();

  await page.goto("/en/billing?period=2026-13");
  await expect(
    page.getByRole("alert").filter({ hasText: "Choose a valid billing month" }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Run Overdue Check & Penalties" })
    .click();
  const overdue = page.getByRole("dialog", {
    name: "Overdue Check & Penalties",
  });
  await expect(overdue.getByText(/Approved rule/)).toBeVisible();
  await overdue
    .getByRole("checkbox", { name: "Select INV-202610-00012" })
    .check();
  await overdue.getByRole("button", { name: "Apply 1 Penalties" }).click();
  await expect(overdue.getByRole("alert")).toContainText(
    "Apply 1 penalties totalling $10.00?",
  );
  await overdue.getByRole("button", { name: "Confirm & Apply" }).click();
  await expect(overdue.getByText(/1 penalties applied/)).toBeVisible();
});
