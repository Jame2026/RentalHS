import { test, expect } from "../setup/browser";

test("property page shows totals, filters rooms and explains a blocked archive", async ({
  page,
}) => {
  await page.goto("/en/properties");
  await page.getByRole("link", { name: "ផ្ទះជួល A" }).click();
  await page.waitForURL("**/en/properties/demo");
  const cards = page.getByLabel("Room summary");
  await expect(cards).toContainText("$3,280.00");
  await expect(cards).toContainText("67% occupied");
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(10);

  await page.getByLabel("Status", { exact: true }).selectOption("available");
  await expect(rows).toHaveCount(3);
  await expect(page).toHaveURL(/status=available/);
  await expect(cards).toContainText("67% occupied");
  await page.goBack();
  await expect(rows).toHaveCount(10);
  await page.getByRole("searchbox").last().fill("sam lee");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(2);

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Floors", { exact: true }).fill("2");
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog
    .getByText("There are rooms on floor 3. Enter 3 or more.")
    .waitFor();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await dialog.getByRole("link", { name: "B-201" }).click();
  await page.waitForURL("**/en/rooms/4");
  await page.getByText("$400.00").waitFor();
});

test("property pages fit the screen and report unknown records", async ({
  page,
}) => {
  for (const locale of ["en", "km"])
    for (const width of [360, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["properties", "properties/demo", "rooms/1"]) {
        await page.goto(`/${locale}/${path}`);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        expect(overflow, `${locale} ${path} ${width}`).toBeLessThanOrEqual(0);
      }
    }
  await page.goto("/en/properties/missing");
  await page.getByText("This property was not found.").waitFor();
  await page.goto("/en/rooms/missing");
  await page.getByText("This room was not found.").waitFor();
});
