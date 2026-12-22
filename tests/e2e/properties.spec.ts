import { test, expect } from "../setup/browser";

test("property settings manage records, status and archive checks", async ({
  page,
}) => {
  await page.goto("/en/properties");
  await expect(
    page.getByRole("link", { name: "Property settings" }),
  ).toHaveCount(0);
  await page.locator('aside a[href="/en/settings"]').click();
  await page.getByRole("link", { name: "Property settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Property settings" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add property" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Property status")).toHaveValue("active");
  await expect(
    dialog.getByText("6 / 15 Required", { exact: false }),
  ).toBeVisible();
  await dialog.getByLabel("Property Name").fill("SR House");
  await expect(
    dialog.getByText("7 / 15 Required", { exact: false }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByLabel("Street address")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  const filter = page.getByLabel("Property status", { exact: true });
  await filter.selectOption("inactive");
  await expect(page.getByText("No matching properties")).toBeVisible();
  await filter.selectOption("active");
  await page.getByRole("searchbox").last().fill("PROP-001");
  await page.getByRole("button", { name: "Edit property" }).click();
  await expect(
    dialog.getByText("15 / 15 Required", { exact: false }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Account number")).toHaveValue("000 123 456");
  await dialog.getByLabel("Electricity rate").fill("0.12345");
  await expect(
    dialog.getByText("14 / 15 Required", { exact: false }),
  ).toBeVisible();
  await dialog.getByLabel("Electricity rate").fill("0.1234");
  const wifi = dialog.getByRole("switch", { name: /WiFi/ });
  await wifi.click();
  await expect(wifi).toHaveAttribute("aria-checked", "false");
  await dialog.getByLabel("Property status").selectOption("maintenance");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Demo: checked, but nothing was saved."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/properties$/);
  await expect(filter).toHaveValue("active");
  await expect(page.getByRole("searchbox").last()).toHaveValue("PROP-001");
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(dialog).toContainText("This property cannot be archived yet");
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Archived", exact: true }).click();
  await expect(page.getByText("No archived properties")).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/properties\?archived=1$/);
});

test("property settings bookmarks and record links return to Settings", async ({
  page,
}) => {
  await page.goto("/en/properties?settings=1");
  await expect(page).toHaveURL(/\/en\/settings\/properties$/);
  await page.getByRole("link", { name: "ផ្ទះជួល A" }).click();
  await page.getByRole("link", { name: "Property settings" }).click();
  await expect(page).toHaveURL(/\/en\/settings\/properties$/);
  await page.goto("/km/properties?settings=1&archived=1");
  await expect(page).toHaveURL(/\/km\/settings\/properties\?archived=1$/);
});

test("bilingual property form fits mobile and desktop", async ({ page }) => {
  for (const [locale, button] of [
    ["km", "បន្ថែមអចលនទ្រព្យ"],
    ["en", "Add property"],
  ]) {
    await page.goto("/" + locale + "/settings/properties");
    await page.getByRole("button", { name: button, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("ឈ្មោះ * / Property Name")).toBeVisible();
    await expect(dialog.getByRole("switch")).toHaveCount(10);
    for (const width of [360, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const box = dialog.locator(".modal-box");
      await expect
        .poll(() => box.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1);
      const panels = await dialog
        .locator("section")
        .evaluateAll((sections) =>
          sections.map((section) => section.getBoundingClientRect().left),
        );
      expect(panels).toHaveLength(8);
      expect(panels[3] > panels[0]).toBe(width >= 1024);
    }
  }
});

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
      for (const path of [
        "properties",
        "settings",
        "settings/properties",
        "properties/demo",
        "rooms/1",
      ]) {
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
