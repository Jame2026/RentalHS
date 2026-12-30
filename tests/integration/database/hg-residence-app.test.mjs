import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import {
  arrive,
  createHgResidence,
  fillHgResidence,
  sokDara,
} from "../../../prisma/seeds/hg-residence.seed.ts";
import { localDate } from "../../../src/shared/utils/date.ts";
import { hashPassword } from "../../../src/backend/auth/password.ts";
import { login, startApp } from "../../setup/app.mjs";
import { withTestDatabase } from "../../setup/database.mjs";

// November at HG Residence, typed into the built app in both languages: enter
// readings, generate billing, take dollars and riel, and open the PDF.
// Needs `pnpm build` first. SCREENSHOT_DIR keeps pictures of each screen.
const password = "synthetic residence password";
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });

const text = {
  en: {
    readings: "Meter Readings",
    electricity: "Electricity, room 103: current reading",
    water: "Water, room 103: current reading",
    save: "Save all",
    lower: "Current reading cannot be lower than 0.",
    billing: "Generate Billing",
  },
  km: {
    readings: "ការកត់ត្រាលេខកុងទ័រ",
    hint: "សូមបញ្ចូលលេខដែលបង្ហាញលើកុងទ័រ មិនមែនបរិមាណប្រើប្រាស់ទេ។",
    billing: "បង្កើតវិក្កយបត្រ",
  },
};

async function seed(db) {
  const passwordHash = await hashPassword(password);
  for (const [id, code] of [
    ["hg-owner", "owner"],
    ["hg-staff", "staff"],
  ]) {
    await db.user.create({
      data: {
        id,
        name: "Keo Sreyneang",
        email: id + "@example.test",
        emailVerified: new Date(),
        passwordHash,
      },
    });
    if (code === "owner") {
      await db.organization.create({
        data: {
          id: "org-hg",
          name: "HG Rental Properties",
          members: { create: { userId: id, role: "owner" } },
        },
      });
    }
  }
  const owner = { id: "hg-owner", organizationId: "org-hg" };
  const { propertyId, roomId } = await createHgResidence(db, owner);
  const staff = await db.role.findUniqueOrThrow({ where: { code: "staff" } });
  await db.membership.create({
    data: { userId: "hg-staff", propertyId, roleId: staff.id },
  });
  const { contractId } = await arrive(db, owner, propertyId, sokDara(roomId));
  return { propertyId, contractId };
}

async function run(db, url) {
  const { propertyId, contractId } = await seed(db);
  const { origin, server } = await startApp(url, 3174);
  const browser = await chromium.launch();
  try {
    const errors = [];
    const page = await browser.newPage({
      baseURL: origin,
      viewport: { width: 1440, height: 900 },
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (entry) => {
      if (
        entry.type() === "error" &&
        /MISSING_MESSAGE|hydrat/i.test(entry.text())
      )
        errors.push(entry.text());
    });
    const shot = async (name) => {
      if (shots)
        await page.screenshot({
          path: path.join(shots, name + ".png"),
          fullPage: true,
        });
    };
    const signIn = async (target, address) => {
      await login(target, address, password);
      await target.waitForURL(/\/dashboard$/);
    };
    await signIn(page, "hg-owner@example.test");

    // Staff type the numbers; a missing row is marked until both are in.
    await page.goto("/en/meter-readings?period=2026-11", {
      waitUntil: "networkidle",
    });
    await expect(
      page.getByRole("heading", { name: text.en.readings, level: 1 }),
    ).toBeVisible();
    const electricity = page.getByLabel(text.en.electricity);
    await electricity.fill("-5");
    await expect(electricity).toHaveAttribute("aria-invalid", "true");
    await electricity.fill("56");
    await electricity.press("Enter");
    await expect(page.getByLabel(text.en.water)).toBeFocused();
    await page.getByLabel(text.en.water).fill("8");
    await expect(page.getByText("56,000៛")).toBeVisible();
    await expect(page.getByText("16,000៛")).toBeVisible();
    await page.getByRole("button", { name: text.en.save }).click();
    await expect(page.getByText("2 readings saved.")).toBeVisible();
    await expect(
      page.getByText("Billing period: November 2026 · HG Residence, Toul Kork"),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Water 2,000៛ per m³. Current numbers become the previous numbers in December.",
      ),
    ).toBeVisible();
    await shot("1-meter-readings-en");

    // December starts from November's numbers, and cannot go below them.
    await page.goto("/en/meter-readings?period=2026-12", {
      waitUntil: "networkidle",
    });
    await electricity.fill("55");
    await expect(
      page.getByText("Current reading cannot be lower than 56."),
    ).toBeVisible();
    await page.getByRole("button", { name: text.en.save }).click();
    await expect(
      page.getByText("Correct the numbers marked in red, then save."),
    ).toBeVisible();
    await shot("2-meter-readings-error-en");

    // The switch keeps the page and remembers the choice for the user.
    await page.goto("/en/meter-readings?period=2026-11", {
      waitUntil: "networkidle",
    });
    const remembered = page.waitForResponse((response) =>
      response.url().endsWith("/viewer/locale"),
    );
    await page.getByRole("button", { name: "ខ្មែរ" }).click();
    await page.waitForURL(/\/km\/meter-readings/);
    await remembered.catch(() => {});
    await expect(
      page.getByRole("heading", { name: text.km.readings, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText(text.km.hint)).toBeVisible();
    await expect(page.getByText("សុខ ដារ៉ា")).toBeVisible();
    await expect
      .poll(
        async () =>
          (await db.user.findUnique({ where: { id: "hg-owner" } })).locale,
      )
      .toBe("km");
    await shot("3-meter-readings-km");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
    await shot("4-meter-readings-km-phone");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Generate Billing shows dollars and riel.
    for (const lang of ["en", "km"]) {
      await page.goto(`/${lang}/billing?period=2026-11`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByText("$103.00").first()).toBeVisible();
      await expect(page.getByText("412,000៛").first()).toBeVisible();
      await shot(`5-generate-billing-${lang}`);
    }
    const answer = await page.request.post("/api/v1/billing/generate", {
      headers: { origin },
      data: {
        period: "2026-11",
        contracts: [{ id: contractId, expectedTotalMinor: "10300" }],
      },
    });
    assert.equal(answer.status(), 200);
    const [{ invoice }] = (await answer.json()).results;

    // The rate changes; the invoice does not.
    await page.goto("/en/settings/exchange-rate", { waitUntil: "networkidle" });
    await page.getByLabel("Riel for $1").fill("41");
    await page.getByRole("button", { name: "Save rate" }).click();
    await expect(
      page.getByText("Enter a rate between 1,000 and 10,000."),
    ).toBeVisible();
    await page.getByLabel("Riel for $1").fill("4,100");
    await page.getByRole("button", { name: "Save rate" }).click();
    await expect(page.getByText("Exchange rate saved.")).toBeVisible();
    await expect(page.getByText("$1 = 4,100៛")).toBeVisible();
    await shot("6-exchange-rate-en");

    // Both spellings find the invoice.
    for (const q of ["សុខ", "Sok"]) {
      await page.goto(`/en/invoices?q=${encodeURIComponent(q)}`);
      await expect(
        page.getByRole("link", { name: invoice.number, exact: true }),
      ).toBeVisible();
    }
    await shot("7-invoices-en");

    // $50.00 and 212,000 riel settle it.
    await page.getByRole("link", { name: invoice.number, exact: true }).click();
    await page.waitForURL(/\/invoices\/[^?]+$/);
    await expect(page.getByText("$1 = 4,000៛")).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("button", { name: "Record Payment" })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount in USD").fill("50");
    await dialog.getByLabel("Amount in KHR").fill("212,100");
    await expect(
      dialog.getByText("This is more than the amount due."),
    ).toBeVisible();
    await dialog.getByLabel("Amount in KHR").fill("212000");
    await expect(dialog.getByText("$103.00").last()).toBeVisible();
    await shot("8-payment-en");
    await dialog.getByRole("button", { name: "Record Payment" }).click();
    await expect(page.getByText("Payment recorded.")).toBeVisible();
    for (const lang of ["en", "km"]) {
      await page.goto(`/${lang}/invoices/${invoice.id}`, {
        waitUntil: "networkidle",
      });
      await expect(
        page
          .getByText(lang === "en" ? "Paid" : "បានបង់", { exact: true })
          .first(),
      ).toBeVisible();
      await expect(page.getByText("212,000៛")).toBeVisible();
      await shot(`9-invoice-${lang}`);
    }

    // The PDF in all three choices, with the Khmer font inside the file.
    const { tenantId } = await db.contractTenant.findFirstOrThrow({
      where: { contractId },
    });
    for (const language of ["both", "km", "en"]) {
      await db.tenant.update({ where: { id: tenantId }, data: { language } });
      const pdf = await page.request.get(`/api/v1/invoices/${invoice.id}/pdf`);
      assert.equal(pdf.headers()["content-type"], "application/pdf");
      const bytes = await pdf.body();
      assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
      // English pages need it too, for the riel sign.
      assert.ok(/Noto-Sans-Khmer/.test(bytes.toString("latin1")), language);
      if (shots)
        (await import("node:fs")).writeFileSync(
          path.join(shots, `invoice-${language}.pdf`),
          bytes,
        );
    }

    // The whole building in December, with one electricity number missing.
    const back = await page.request.put("/api/v1/exchange-rate", {
      headers: { origin },
      data: { rate: "4000", effectiveDate: localDate() },
    });
    assert.equal(back.status(), 200);
    await fillHgResidence(
      db,
      { id: "hg-owner" },
      propertyId,
      contractId,
      "2026-12-24",
    );
    for (const lang of ["en", "km"]) {
      await page.goto(`/${lang}/meter-readings?period=2026-12`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByText("507 kWh")).toBeVisible();
      await expect(page.getByText("69 m³")).toBeVisible();
      await expect(page.locator("tbody tr")).toHaveCount(6);
      await shot(`10-december-${lang}`);
      await page.goto(`/${lang}/billing?period=2026-12`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByText("$94.00").first()).toBeVisible();
      await expect(page.getByText("376,000៛").first()).toBeVisible();
      await shot(`11-december-billing-${lang}`);
    }

    // Staff enter readings without seeing any price, and open no invoice.
    const staff = await (
      await browser.newContext({ baseURL: origin })
    ).newPage();
    await signIn(staff, "hg-staff@example.test");
    const seen = await (
      await staff.request.get("/api/v1/meter-readings?period=2026-11")
    ).json();
    assert.deepEqual([seen.canSave, seen.canBill], [true, false]);
    assert.deepEqual(
      [seen.rows[0].electricity.charge, seen.rows[0].electricity.rate],
      [null, null],
    );
    assert.equal(
      (await staff.request.get(`/api/v1/invoices/${invoice.id}`)).status(),
      403,
    );
    assert.equal(
      (await staff.request.get("/api/v1/exchange-rate")).status(),
      403,
    );
    const refused = await staff.request.post(
      `/api/v1/invoices/${invoice.id}/payments`,
      {
        headers: { origin },
        data: {
          parts: [],
          date: "2026-12-01",
          requestKey: crypto.randomUUID(),
        },
      },
    );
    assert.equal(refused.status(), 403);

    // A saved language wins over the language of the sign-in page.
    const again = await (
      await browser.newContext({ baseURL: origin })
    ).newPage();
    await db.user.update({ where: { id: "hg-owner" }, data: { locale: "km" } });
    await signIn(again, "hg-owner@example.test");
    assert.match(again.url(), /\/km\/dashboard$/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.kill();
  }
}

test(
  "HG Residence in the browser, in English and Khmer",
  { timeout: 240000 },
  async () => {
    await withTestDatabase(run, async () => {});
  },
);
