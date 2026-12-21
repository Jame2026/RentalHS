import type { Page } from "playwright/test";
import { test, expect } from "../setup/browser";
import km from "../../messages/km/tenants.json";
import kmValidation from "../../messages/km/validation.json";

const png = {
  name: "me.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  ),
};
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

test("a tenant profile is reviewed before it is saved without a room", async ({
  page,
}) => {
  await page.goto("/en/tenants/create", { waitUntil: "networkidle" });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const review = page.getByRole("button", { name: "Review tenant" });
  await expect(field("Room")).toHaveValue("");
  await expect(field("Move-in date")).toHaveCount(0);
  await review.click();
  await expect(field("Full name")).toBeFocused();

  // A file that is not a photo is refused.
  await field("Upload photo").setInputFiles({
    ...png,
    name: "x.pdf",
    mimeType: "application/pdf",
  });
  await expect(
    page.getByText("Choose a JPG or PNG photo up to 2 MB."),
  ).toBeVisible();
  await field("Upload photo").setInputFiles(png);
  await expect(page.locator("form img")).toBeVisible();

  await page.getByRole("button", { name: "Emergency contact" }).click();
  await field("Relationship").fill("Aunt");
  await field("Full name").fill("Sok Mina");
  await field("Phone number").fill("012 345 678");
  await review.click();
  await expect(page.getByText("Enter the contact's name.")).toBeVisible();

  await page.getByRole("button", { name: "Clear form" }).click();
  await expect(field("Full name")).toHaveValue("");
  await expect(page.locator("form img")).toHaveCount(0);
  await page.getByRole("button", { name: "Use sample data" }).click();
  await expect(field("Contact name")).not.toHaveValue("");
  await review.click();
  await expect(
    page.getByRole("heading", { name: "Check the details before saving" }),
  ).toBeFocused();
  await expect(page.getByText("Assign later")).toBeVisible();
  await page.getByRole("button", { name: "Back to edit" }).click();
  await expect(field("Phone number")).toHaveValue("012 345 678");
  await review.click();
  await page.getByRole("button", { name: "Create tenant" }).click();
  await page.waitForURL("**/en/tenants");
});

test("tenant registration checks each part and totals the money", async ({
  page,
}) => {
  await page.goto("/en/tenants/create", { waitUntil: "networkidle" });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const save = page.getByRole("button", { name: "Review tenant" });
  await field("Room").selectOption("3");
  await expect(field("Monthly rent")).toHaveValue("300");

  await field("End date (optional)").fill("2020-01-01");
  await field("Security deposit (USD)").fill("abc");
  await save.click();
  await expect(field("Full name")).toBeFocused();
  await expect(field("Full name")).toHaveAccessibleDescription(
    "Enter the tenant's name.",
  );
  await expect(
    page.getByText("Choose a date on or after the move-in date."),
  ).toBeVisible();
  await expect(
    page.getByText("Enter an amount greater than zero."),
  ).toBeVisible();

  await field("Full name").fill("សុខ សុភា");
  await field("Phone number").fill("012 345 678");
  await field("End date (optional)").fill("");
  await field("Security deposit (USD)").fill("300");
  await field("Advance payment (USD)").fill("50.50");
  await expect(field("Paid by")).toBeVisible();
  await page.getByRole("button", { name: "Add charge" }).click();
  await field("Charge name").fill("Internet");
  await field("Amount (USD)").fill("5");

  // Readings are checked against the room's meter.
  await field("Electricity reading").fill("1100");
  await field("Water reading").fill("5");
  await save.click();
  await expect(
    page.getByText("This is lower than the last reading."),
  ).toBeVisible();
  await field("Electricity reading").fill("1200");
  await save.click();
  await expect(field("Water meter number")).toBeFocused();
  await field("Water meter number").fill("W-103");
  await save.click();
  const summary = page.getByRole("complementary", { name: "Summary" });
  await expect(summary.getByText("$305.00")).toBeVisible();
  await expect(summary.getByText("$350.50")).toBeVisible();
  await expect(summary.getByText("-$50.50")).toBeVisible();
  await page.getByRole("button", { name: "Create tenant" }).click();
  await page.waitForURL("**/en/tenants/3");
  await expect(page.getByText("សុខ សុភា")).toBeVisible();
});

test("Khmer registration fits a phone and switches to riel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/km/tenants/create", { waitUntil: "networkidle" });
  await page.locator("[name=roomId]").selectOption("3");
  await page.getByRole("button", { name: km.regEmergency }).click();
  await page.getByRole("button", { name: km.regFeeAdd }).click();
  await page.locator("[name=currency]").selectOption("KHR");
  await expect(page.locator("[name=rent]")).toHaveValue("");
  await page.locator("[name=name]").fill("សុខ សុភា");
  await page.locator("[name=phone]").fill("012345678");
  await page.locator("[name=rent]").fill("400000.5");
  await page.getByRole("button", { name: km.regReview }).click();
  await expect(page.locator("[name=rent]")).toHaveAccessibleDescription(
    kmValidation.fieldAmountKhr,
  );
  const escaped = await page
    .locator(".panel")
    .evaluateAll((panels) =>
      panels.flatMap((panel) =>
        [...panel.querySelectorAll("input, select, button")]
          .filter(
            (node) =>
              node.getBoundingClientRect().right >
              panel.getBoundingClientRect().right,
          )
          .map((node) => node.outerHTML.slice(0, 80)),
      ),
    );
  expect(escaped).toEqual([]);
  expect(await fits(page)).toBeLessThanOrEqual(360);
  await page.locator("[name=rent]").fill("400000");
  await page.locator("[name='fees.0.description']").fill("Internet");
  await page.locator("[name='fees.0.amount']").fill("20000");
  await page.getByRole("button", { name: km.regReview }).click();
  await expect(page.getByText(km.regReviewTitle)).toBeVisible();
  expect(await fits(page)).toBeLessThanOrEqual(360);
});
