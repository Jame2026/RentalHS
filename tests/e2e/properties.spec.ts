import { test, expect } from "../setup/browser";

test("owners manage property forms without removing records", async ({
  page,
}) => {
  await page.goto("/en/settings/properties");
  await page.getByRole("button", { name: "Create form" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Form name").fill("Villa intake");
  await expect(dialog.getByLabel("Property Name")).toBeDisabled();
  await dialog.getByLabel("Owner email").uncheck();
  await dialog.getByRole("button", { name: "Save form" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Villa intake" });
  await row.getByRole("button", { name: "Disable" }).click();
  await expect(row.getByRole("button", { name: "Enable" })).toBeVisible();
  await row.getByRole("button", { name: "Enable" }).click();
  await row.getByRole("button", { name: "Use form" }).click();
  await expect(page.locator("main form").getByLabel("Owner email")).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Manage forms" }).click();
  await row.getByRole("button", { name: "Delete form" }).click();
  await dialog.getByRole("button", { name: "Delete form" }).click();
  await expect(row).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Property records" }),
  ).toHaveCount(0);
});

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
    page.getByRole("heading", { name: /Properties Settings/ }),
  ).toBeVisible();
  await page.goto("/en/settings/properties?records=1");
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
  await expect(dialog.getByLabel("Street Address")).toHaveAttribute(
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
  await expect(dialog.getByLabel("Account Number")).toHaveValue("000 123 456");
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
  await expect(page).toHaveURL(/\/settings\/properties\?records=1$/);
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
  await page.goto("/en/settings/properties?records=1");
  await page.getByRole("link", { name: "ផ្ទះជួល A" }).click();
  await page.getByRole("link", { name: "Property settings" }).click();
  await expect(page).toHaveURL(/\/en\/settings\/properties\?records=1$/);
  await page.goto("/km/properties?settings=1&archived=1");
  await expect(page).toHaveURL(/\/km\/settings\/properties\?archived=1$/);
});

test("property settings use current data, reset and save without JSON export", async ({
  page,
}) => {
  await page.goto("/en/settings/properties?form=standard");
  const form = page.locator("main form");
  const rate = form.getByLabel("Water Rate");
  await expect(rate).toHaveValue("0.5");
  await rate.clear();
  await expect(form.getByText(/14 \/ 15 Required Completed/)).toBeVisible();
  await expect(form.getByText("4 / 5", { exact: true })).toBeVisible();
  await form.getByRole("button", { name: "Reset" }).click();
  await expect(rate).toHaveValue("0.5");
  await form.getByRole("switch", { name: /WiFi/ }).click();
  await expect(form.getByRole("button", { name: "Export JSON" })).toHaveCount(
    0,
  );
  await form.getByRole("button", { name: "Save Settings" }).click();
  await expect(
    page.getByText("Demo: checked, but nothing was saved."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Add property" }).click();
  await expect(form.getByLabel("Property Name")).toHaveValue("");
});

test("property settings follow the dashboard theme", async ({ page }) => {
  await page.goto("/en/settings/properties?form=standard");
  const form = page.locator("main form");
  const save = form.getByRole("button", { name: "Save Settings" });
  await expect(save).toHaveClass(/btn-primary/);
  const card = form.locator("section").first();
  const background = await card.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(card).not.toHaveCSS("background-color", background);
});

test("property settings switch languages and fit mobile and desktop", async ({
  page,
}) => {
  await page.goto("/km/settings/properties?form=standard");
  for (const locale of ["km", "en"]) {
    const km = locale === "km";
    if (!km) {
      await page.getByRole("button", { name: "English", exact: true }).click();
      await page.waitForURL("**/en/settings/properties?form=standard");
    }
    const dialog = page.locator("main form");
    await expect(
      dialog.getByLabel(km ? "ឈ្មោះ *" : "Property Name *", { exact: true }),
    ).toBeVisible();
    await expect(dialog).not.toContainText(
      km
        ? /Property Name|Required Info|Room rental|Parking/
        : /[\u1780-\u17ff]/,
    );
    await expect(
      dialog.getByPlaceholder(km ? "លេខផ្ទះ និងផ្លូវ" : "House no. & street"),
    ).toBeVisible();
    await expect(
      dialog.getByRole("switch", { name: km ? "ចំណត" : "Parking", exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("option", {
        name: km ? "កំពុងប្រើ" : "Active",
        exact: true,
      }),
    ).toHaveCount(1);
    await expect(dialog.getByRole("switch")).toHaveCount(10);
    await expect(dialog.locator("label").first()).toHaveCSS(
      "font-family",
      km ? /^"Kantumruy Pro"/ : /^Inter/,
    );
    await expect(
      dialog.getByLabel(km ? "អត្រាអគ្គិសនី" : "Electricity Rate"),
    ).toHaveCSS("font-size", "16px");
    for (const width of [360, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const box = dialog;
      await expect
        .poll(() => box.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1);
      const panels = await dialog
        .locator("section")
        .evaluateAll((sections) =>
          sections.map((section) => section.getBoundingClientRect().left),
        );
      expect(panels).toHaveLength(8);
      expect(panels[3]).toBe(panels[0]);
      expect(panels[4] > panels[0]).toBe(width >= 1024);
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

test("anywhere on a property row opens the property", async ({ page }) => {
  for (const [locale, width, hint] of [
    ["en", 1440, "Search properties"],
    ["km", 390, "ស្វែងរកអចលនទ្រព្យ"],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/${locale}/properties`, { waitUntil: "networkidle" });
    await expect(page.getByPlaceholder(hint)).toBeVisible();
    const row = page.getByRole("table").getByRole("row").nth(1);
    // The code on a phone, the last number on a desktop: neither is the name.
    const cells = row.getByRole("cell");
    const cell = width < 768 ? cells.first() : cells.last();
    const box = (await cell.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(new RegExp(`/${locale}/properties/demo$`));
  }
});
