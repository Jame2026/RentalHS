import { test, expect } from "../setup/browser";
for (const [locale, width] of [
  ["en", 1280],
  ["km", 375],
] as const) {
  test(
    "create a maintenance room with property defaults · " + locale,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await page.goto("/" + locale + "/rooms");
      await page.locator("main button.btn-primary").first().click();
      const dialog = page.getByRole("dialog");
      const field = (key: string) => dialog.locator('[name="' + key + '"]');
      await field("unit").fill("New-G01");
      await expect(field("capacity")).toHaveValue("2");
      await field("floor").selectOption("0");
      await field("rent").fill("125.50");
      await expect(field("defaultDeposit")).toHaveValue("125.50");
      await field("defaultDeposit").fill("100");
      await field("rent").fill("130");
      await expect(field("defaultDeposit")).toHaveValue("100");
      await field("status").selectOption("maintenance");
      await dialog.locator("summary").nth(2).click();
      await expect(field("electricityRateOverride")).toHaveAttribute(
        "placeholder",
        "0.25",
      );
      await field("waterRateOverride").fill("0");
      await expect
        .poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
        .toBe(true);
      await dialog.locator('button[type="submit"]').click();
      await expect(page.getByText("New-G01")).toBeVisible();
      await page.locator("main select").first().selectOption("available");
      await expect(page.getByText("New-G01")).toHaveCount(0);
    },
  );
}
