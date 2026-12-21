import { test, expect } from "../setup/browser";
import km from "../../messages/km/contracts.json";

const demoSaved = "Demo: the form is valid. Nothing was saved.";
const first = "/en/contracts/sample-contract-1";

test("contracts open from the list and filter through the URL", async ({
  page,
}) => {
  await page.goto("/en/contracts", { waitUntil: "networkidle" });
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(11);
  await page.getByRole("combobox", { name: "Status" }).selectOption("expired");
  await page.getByRole("button", { name: "Filter" }).click();
  await page.waitForURL("**/en/contracts?state=expired");
  await expect(rows).toHaveCount(2);
  await rows.nth(1).getByRole("link").click();
  await expect(page.getByText("Expired 5 days ago")).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await page.waitForURL("**/en/contracts");
});

test("each card shows its facts and its forms are checked", async ({
  page,
}) => {
  await page.goto(first, { waitUntil: "networkidle" });
  await expect(page.getByText("23 days", { exact: true })).toBeVisible();
  await expect(page.getByText("1,000៛/kWh (default)")).toBeVisible();
  await expect(page.getByText("$0.50/m³", { exact: true })).toBeVisible();
  await expect(page.getByText(/^1 of 2 allowed/)).toBeVisible();
  await expect(page.getByText(/^No signed copy uploaded yet/)).toBeVisible();

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Edit Details" }).click();
  await dialog.getByLabel("Monthly rent (USD)").fill("0");
  await dialog.getByLabel("Payment due day").fill("29");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    dialog.getByLabel("Monthly rent (USD)"),
  ).toHaveAccessibleDescription("Enter a valid number.");
  await dialog.getByLabel("Monthly rent (USD)").fill("150");
  await dialog.getByLabel("Payment due day").fill("15");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(demoSaved)).toBeVisible();

  // Masked until the owner asks.
  await expect(page.getByText("•••••5678")).toBeVisible();
  await page.getByRole("button", { name: /^Show the full ID/ }).click();
  await expect(page.getByText("012345678")).toBeVisible();

  // The wrong kind of file never leaves the browser.
  await page.getByLabel("Signed copy").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello"),
  });
  await page.getByRole("button", { name: "Upload Signed Copy" }).click();
  await expect(page.getByText("Choose a PDF, JPG or PNG file.")).toBeVisible();
  // One that only claims to be a PDF is refused by the server.
  await page.getByLabel("Signed copy").setInputFiles({
    name: "fake.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("<html>"),
  });
  await page.getByRole("button", { name: "Upload Signed Copy" }).click();
  await expect(
    page.getByText("Not saved. Check the details you entered."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Renew" }).click();
  await dialog.getByRole("button", { name: "Create renewal" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(demoSaved)).toBeVisible();

  await page.getByRole("button", { name: "Email Agreement" }).click();
  const send = dialog.getByRole("button", { name: "Send email" });
  await expect(send).toBeDisabled();
  await dialog.getByLabel("This address is correct").check();
  await send.click();
  await expect(dialog).toBeHidden();
});

test("a deposit settlement is previewed before it is confirmed", async ({
  page,
}) => {
  await page.goto(first, { waitUntil: "networkidle" });
  const mode = page.getByLabel("Settlement");
  await expect(page.getByText("Pays INV-202611-00007")).toBeVisible();
  await mode.selectOption("forfeit");
  await page.getByRole("button", { name: "Settle deposit" }).click();
  await expect(
    page.getByLabel("Reason for the forfeited amount"),
  ).toHaveAccessibleDescription("Enter a reason.");
  await mode.selectOption("split");
  await page.getByRole("button", { name: "Settle deposit" }).click();
  await expect(
    page.getByText(/^Applied, refunded and forfeited must add up/),
  ).toBeVisible();
  await mode.selectOption("refund");
  await page.getByRole("button", { name: "Settle deposit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Refunded")).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm settlement" }).click();
  await expect(page.getByText(demoSaved)).toBeVisible();

  // Without an email address the button is off and says why.
  await page.goto("/en/contracts/sample-contract-2");
  const email = page.getByRole("button", { name: "Email Agreement" });
  await expect(email).toBeDisabled();
  await expect(email).toHaveAccessibleDescription(/no email address/);
});

test("Khmer checkout walks through every step on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/km/contracts/sample-contract-1", {
    waitUntil: "networkidle",
  });
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: km.conMore }).click();
  await expect(page.getByRole("link", { name: km.conPrint })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: km.conCheckout }).click();
  await page.waitForURL("**/checkout");
  const heading = page.getByRole("heading", { level: 2 });
  const next = page.getByRole("button", { name: km.conNext });
  await next.click();
  await expect(heading).toHaveText(km.conStepMeters);
  await expect(heading).toBeFocused();
  await next.click();
  await expect(page.getByText(km.conReadingLow).first()).toBeVisible();
  const fields = page.getByRole("textbox");
  await fields.nth(0).fill("1240");
  await fields.nth(1).fill("១០៥");
  await next.click();
  await expect(heading).toHaveText(km.conStepDamage);
  await page.getByRole("button", { name: km.conDamageAdd }).click();
  await page.getByLabel(km.conDamageName).fill("ទ្វារខូច");
  await fields.nth(1).fill("10");
  await next.click();
  await expect(page.getByText("ទ្វារខូច")).toBeVisible();
  await next.click();
  await expect(heading).toHaveText(km.conStepDeposit);
  await next.click();
  await expect(heading).toHaveText(km.conStepReview);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: km.conCheckoutConfirm }).click();
  await expect(page.getByText(km.conDemoSaved)).toBeVisible();
});
