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
  const preview = page
    .getByRole("link", { name: /^(Preview PDF|មើល PDF ជាមុន)/ })
    .first();
  const downloadLink = page
    .getByRole("link", { name: /^(Download PDF|ទាញយក PDF)/ })
    .first();
  await expect(preview).toHaveAttribute("target", "_blank");
  const href = await downloadLink.getAttribute("href");
  const inline = `${href}?disposition=inline`;
  await expect(preview).toHaveAttribute("href", inline);
  const response = await page.request.get(inline);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect(response.headers()["content-disposition"]).toMatch(/^inline;/);

  const download = page.waitForEvent("download");
  await downloadLink.click();
  const file = await download;
  expect(await file.failure()).toBeNull();
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
});
