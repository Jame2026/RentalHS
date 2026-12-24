import { test, expect } from "../setup/browser";
import { readFile } from "node:fs/promises";

test("Khmer fonts, theme switching and invoice download", async ({ page }) => {
  await page.goto("/en/invoices");
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.locator("html[data-theme=dark]").waitFor();
  await page.getByRole("button", { name: "ខ្មែរ" }).click();
  await page.locator("html[lang=km]").waitFor();
  const weights = await page.evaluate(async () => {
    const result = [];
    for (const weight of [400, 600]) {
      const faces = await document.fonts.load(
        `${weight} 18px "Kantumruy Pro"`,
        "ផ្ទះជួល",
      );
      result.push(...faces.map((face) => face.weight));
    }
    return result;
  });

  expect(weights).toEqual(["400", "600"]);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /^PDF/ }).first().click();
  const file = await download;
  expect(await file.failure()).toBeNull();
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
});
