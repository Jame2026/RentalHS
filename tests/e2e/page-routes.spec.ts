import { test, expect } from "playwright/test";

test("sidebar switches sections without reloading the document", async ({
  page,
}) => {
  await page.goto("/en/dashboard");
  await expect(page.locator("main h1")).toBeVisible();
  const origin = await page.evaluate(() => performance.timeOrigin);
  for (const section of [
    "rooms",
    "tenants",
    "properties",
    "rooms",
    "invoices",
  ]) {
    const link = page.locator(`aside a[href="/en/${section}"]`);
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.locator("main h1")).toHaveText(section, {
      ignoreCase: true,
    });
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  }
});

test("Khmer pages resolve and the tenant portal excludes owner data", async ({
  request,
}) => {
  for (const path of [
    "login",
    "forgot-password",
    "reset-password",
    "rooms",
    "invoices",
    "portal/dashboard",
    "portal/invoices",
    "portal/payments",
    "portal/contracts",
    "properties",
    "properties/demo",
    "rooms/1",
    "settings",
  ]) {
    const response = await request.get("/km/" + path);
    expect(response.status(), path).toBe(200);
    if (path.startsWith("portal"))
      expect(await response.text()).not.toContain("Sok Dara");
  }
});

test("signed-out owner routes redirect to the localized login", async ({
  request,
}) => {
  for (const locale of ["en", "km"]) {
    for (const path of [
      "dashboard",
      "rooms",
      "rooms/1",
      "properties",
      "properties/1",
      "tenants/1",
      "invoices",
    ]) {
      const response = await request.get(
        `http://127.0.0.1:3148/${locale}/${path}`,
        {
          maxRedirects: 0,
        },
      );
      expect(response.status()).toBe(307);
      expect(
        new URL(response.headers().location, response.url()).pathname,
      ).toBe(`/${locale}/login`);
    }
  }
});
