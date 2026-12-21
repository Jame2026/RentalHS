import type { Locator, Page } from "playwright/test";
import { test, expect } from "../setup/browser";
import enValidation from "../../messages/en/validation.json";
import kmValidation from "../../messages/km/validation.json";
import enShell from "../../messages/en/shell.json";
import kmShell from "../../messages/km/shell.json";
import enPayments from "../../messages/en/payments.json";
import kmPayments from "../../messages/km/payments.json";
import enCommon from "../../messages/en/common.json";
import kmCommon from "../../messages/km/common.json";
import enDashboard from "../../messages/en/dashboard.json";
import kmDashboard from "../../messages/km/dashboard.json";

// G04 acceptance: complete a form by keyboard at 360 px and desktop width
// without clipped controls.
const text = {
  en: {
    ...enValidation,
    ...enShell,
    ...enPayments,
    ...enCommon,
    ...enDashboard,
  },
  km: {
    ...kmValidation,
    ...kmShell,
    ...kmPayments,
    ...kmCommon,
    ...kmDashboard,
  },
};
const sizes = [
  { width: 360, height: 640 },
  { width: 1440, height: 900 },
];

// Presses Tab until the target has focus, as a keyboard user would. Fails
// when the target cannot be reached.
async function tabTo(page: Page, target: Locator) {
  for (let step = 0; step < 60; step++) {
    if (await target.evaluate((node) => node === document.activeElement))
      return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Not reachable by keyboard: " + target);
}

// The focused control must be inside the window, uncovered, and wide enough
// for its own text.
async function expectUnclipped(page: Page) {
  const problem = await page.evaluate(() => {
    const node = document.activeElement as HTMLElement;
    const box = node.getBoundingClientRect();
    if (box.left < 0 || box.right > innerWidth) return "outside horizontally";
    if (box.top < 0 || box.bottom > innerHeight) return "outside vertically";
    const top = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    if (!top || !(node.contains(top) || top.contains(node))) return "covered";
    if (node.tagName === "BUTTON" && node.scrollWidth > node.clientWidth + 1)
      return "text cut off";
    return "";
  });
  expect(problem).toBe("");
}

for (const locale of ["en", "km"] as const)
  for (const size of sizes)
    test(`payment form by keyboard at ${size.width} px in ${locale}`, async ({
      page,
    }) => {
      const t = text[locale];
      await page.setViewportSize(size);
      await page.goto(`/${locale}/dashboard`, { waitUntil: "networkidle" });

      // The skip link comes first and jumps past the navigation.
      await page.keyboard.press("Tab");
      await expect(
        page.getByRole("link", { name: t.skipToContent }),
      ).toBeFocused();
      await expectUnclipped(page);
      await page.keyboard.press("Enter");
      await expect(page.locator("#main")).toBeFocused();

      await page.reload({ waitUntil: "networkidle" });
      const opener = page
        .getByRole("banner")
        .getByRole("button", { name: t.recordPayment });
      await tabTo(page, opener);
      await expectUnclipped(page);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: t.recordPayment });
      const invoice = dialog.getByLabel(t.invoiceNumber);
      const amount = dialog.getByLabel(t.colAmount);
      const submit = dialog.getByRole("button", { name: t.recordPayment });
      await expect(invoice).toBeFocused();

      // Submitting empty explains each field and returns to the first one.
      await page.keyboard.press("Enter");
      await expect(invoice).toBeFocused();
      await expect(invoice).toHaveAttribute("aria-invalid", "true");
      await expect(invoice).toHaveAccessibleDescription(t.fieldInvoice);
      await expect(amount).toHaveAccessibleDescription(t.fieldAmount);

      await page.keyboard.type("INV-202612-00001");
      for (const control of [
        amount,
        dialog.getByLabel(t.currency),
        dialog.getByLabel(t.colMethod),
        dialog.getByLabel(t.colDate),
        dialog.getByRole("button", { name: t.close }),
        submit,
      ]) {
        await tabTo(page, control);
        await expectUnclipped(page);
        if (control === amount) await page.keyboard.type("120.50");
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.keyboard.press("Enter");
      await expect(dialog.getByRole("status")).toHaveText(t.paymentsPending);
      await expect(dialog.locator('[aria-invalid="true"]')).toHaveCount(0);

      // Escape closes the form and focus goes back to where it was opened.
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });

test("pages and controls fit a 360 px screen", async ({ page }) => {
  await page.setViewportSize(sizes[0]);
  for (const path of [
    "dashboard",
    "rooms",
    "tenants",
    "tenants/create",
    "tenants/sample-tenant/ledger",
    "billing?period=2026-11",
    "invoices",
    "properties",
    "forgot-password",
  ]) {
    await page.goto("/km/" + path);
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width, path).toBeLessThanOrEqual(360);
    // Controls stay inside their card apart from tables, which scroll inside it.
    const escaped = await page.locator(".panel").evaluateAll((panels) =>
      panels.flatMap((panel) =>
        [...panel.querySelectorAll("button, input, select, a.btn")]
          .filter((node) => !node.closest("table"))
          .filter(
            (node) =>
              node.getBoundingClientRect().right >
              panel.getBoundingClientRect().right,
          )
          .map((node) => node.outerHTML.slice(0, 80)),
      ),
    );
    expect(escaped, path).toEqual([]);
  }
});

test("header names the property and section, and the theme is remembered", async ({
  page,
}) => {
  await page.goto("/en/rooms");
  const header = page.getByRole("banner");
  await expect(header.getByText("ផ្ទះជួល A")).toBeVisible();
  await expect(header.getByText("Rooms", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: enCommon.theme }).click();
  await page.goto("/en/tenants/sample-tenant/ledger");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(header.getByText("Tenants", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: enCommon.theme }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("sign-in errors appear beside each field in the page language", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:3148/km/login", {
    waitUntil: "networkidle",
  });
  const email = page.locator("[name=email]");
  await email.focus();
  await page.keyboard.press("Enter");
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(kmValidation.fieldEmail);
  await expect(page.locator("[name=password]")).toHaveAccessibleDescription(
    kmValidation.fieldPassword,
  );
});
