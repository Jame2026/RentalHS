import { test, expect } from "../setup/browser";
import en from "../../messages/en/meters.json";
import km from "../../messages/km/meters.json";

for (const [lang, t] of [
  ["en", en],
  ["km", km],
] as const)
  test(`meter readings check numbers as they are typed (${lang})`, async ({
    page,
  }) => {
    await page.goto(`/${lang}/meter-readings?period=2026-11`);
    await expect(page.getByText(t.mtrHint)).toBeVisible();
    const input = page.getByLabel(
      t.mtrInput
        .replace("{utility}", t.mtrElectricity)
        .replace("{room}", "A-101"),
    );
    await expect(input).toHaveValue("1350");
    await input.fill("1100");
    await expect(input).toHaveAccessibleDescription(
      t.mtrLower.replace("{previous}", "1,200"),
    );
    // Khmer digits count as numbers too.
    await input.fill("១៣៦០");
    await expect(input).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByText("160 kWh")).toBeVisible();
    // Demo readings are never saved.
    await expect(page.getByRole("button", { name: t.mtrSave })).toBeDisabled();
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }
  });
