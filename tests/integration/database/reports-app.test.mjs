import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import { hashPassword } from "../../../src/backend/auth/password.ts";
import { localDate } from "../../../src/shared/utils/date.ts";
import { login, startApp } from "../../setup/app.mjs";
import { withTestDatabase } from "../../setup/database.mjs";

// The Reports page and the shared report layout in the built app: who sees
// what, filters in the address, totals, CSV, print, both languages and a phone.
// Needs `pnpm build` first. SCREENSHOT_DIR keeps pictures of each screen.
const password = "synthetic report password";
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
// Sixty payments of $81.25 to $155.00, each in riel at its own rate.
const totals = /\$7,087\.50\s*28,772,375៛/;

async function run(db, url) {
  const passwordHash = await hashPassword(password);
  for (const code of ["owner", "manager", "staff"]) {
    const role = await db.role.findUniqueOrThrow({ where: { code } });
    await db.user.create({
      data: {
        id: "rep-" + code,
        name: "Rep </style> " + code,
        email: `rep-${code}@example.test`,
        emailVerified: new Date(),
        passwordHash,
        memberships: { create: { propertyId: "default", roleId: role.id } },
      },
    });
  }
  const { origin, server } = await startApp(url, 3177, {
    SAMPLE_REPORT: "true",
  });
  const browser = await chromium.launch();
  try {
    const errors = [];
    const open = async (code) => {
      const page = await browser.newPage({
        baseURL: origin,
        viewport: { width: 1440, height: 900 },
      });
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (entry) => {
        if (/MISSING_MESSAGE|hydrat/i.test(entry.text()))
          errors.push(entry.text());
      });
      await login(page, `rep-${code}@example.test`, password);
      await page.waitForURL(/\/dashboard$/);
      return page;
    };
    const shot = async (page, name) => {
      if (shots)
        await page.screenshot({
          path: path.join(shots, name + ".png"),
          fullPage: true,
        });
    };
    const narrow = async (page) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        )
        .toBeLessThanOrEqual(0);
    };
    const cardsIn = (page, id) =>
      page.locator(`section[aria-labelledby=reports-${id}] li`);

    // Test 1, with the extra development group of the sample report.
    for (const code of ["owner", "manager"]) {
      const page = await open(code);
      await page.goto("/en/reports", { waitUntil: "networkidle" });
      for (const [id, count] of [
        ["tenants", 4],
        ["rooms", 3],
        ["billing", 3],
        ["collections", 3],
        ["development", 1],
      ])
        await expect(cardsIn(page, id)).toHaveCount(count);
      await expect(page.getByText("Coming soon")).toHaveCount(13);
      await expect(page.locator("main li a")).toHaveCount(1);
      await page.close();
    }

    const page = await open("owner");
    await page.goto("/en/reports", { waitUntil: "networkidle" });
    await expect(page.locator('aside a[href="/en/reports"]')).toHaveAttribute(
      "aria-current",
      "page",
    );
    await shot(page, "en-reports");
    await page.goto("/km/reports", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "របាយការណ៍ និងការវិភាគ" }),
    ).toBeVisible();
    await expect(page.getByText("នឹងមានឆាប់ៗ")).toHaveCount(13);
    await shot(page, "km-reports");
    await narrow(page);
    await shot(page, "km-reports-phone");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Test 5: 25 rows on the page, all 60 in the totals and the CSV.
    await page.goto("/en/reports", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /^Sample Report/ }).click();
    await page.waitForURL("**/en/reports/sample");
    const rows = page.locator("tbody tr");
    const foot = page.locator("tfoot");
    await expect(rows).toHaveCount(25);
    await expect(foot).toHaveText(/Total \(60 rows\)/);
    await expect(foot).toHaveText(totals);
    await page.waitForLoadState("networkidle");
    await shot(page, "en-report-sample");
    await page.getByRole("link", { name: "Next", exact: true }).click();
    await page.waitForURL("**page=2**");
    await page.getByRole("link", { name: "Next", exact: true }).click();
    await page.waitForURL("**page=3**");
    await expect(rows).toHaveCount(10);
    await expect(foot).toHaveText(totals);
    // Sorting covers every row and goes back to the first page.
    await page.getByRole("link", { name: "Amount", exact: true }).click();
    await page.waitForURL("**sort=amount&dir=asc**");
    await page.getByRole("link", { name: "Amount", exact: true }).click();
    await page.waitForURL("**sort=amount&dir=desc**");
    await expect(rows.first()).toHaveText(/SAMPLE-0060/);

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download CSV" }).click();
    assert.equal(
      (await download).suggestedFilename(),
      `sample-${localDate()}.csv`,
    );
    // Test 6: the bytes Excel needs, and Khmer names that survive.
    const answer = await page.request.get(
      "/api/v1/reports/sample/csv?locale=km",
    );
    const bytes = await answer.body();
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const lines = new TextDecoder("utf-8", { fatal: true })
      .decode(bytes)
      .trimEnd()
      .split("\r\n")
      .map((line) => line.split(","));
    assert.equal(lines.length, 61);
    assert.deepEqual(lines[1].slice(0, 3), [
      "2026-01-09",
      "SAMPLE-0001",
      "ជា វណ្ណៈ",
    ]);
    assert.equal(
      lines.slice(1).reduce((sum, line) => sum + Number(line.at(-2)), 0),
      7087.5,
    );

    // Test 4: filters live in the address.
    await page.goto("/en/reports/sample", { waitUntil: "networkidle" });
    await page.locator("[name=tenantId]").selectOption({ label: "Sok Dara" });
    await page.locator("[name=status]").selectOption({ label: "Paid" });
    await page.locator("[name=from]").fill("2026-02-01");
    await page.locator("[name=to]").fill("2026-09-30");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL("**status=paid**");
    await expect(page.getByText("Feb 1, 2026 – Sep 30, 2026")).toBeVisible();
    const filtered = await foot.innerText();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("[name=tenantId]")).toHaveValue("sample-3");
    await expect(page.locator("[name=status]")).toHaveValue("paid");
    await expect(page.locator("[name=from]")).toHaveValue("2026-02-01");
    assert.equal(await foot.innerText(), filtered);
    const print = await page
      .getByRole("link", { name: "Print" })
      .getAttribute("href");
    assert.match(print, /tenantId=sample-3/);

    // Nothing found, and a link with a wrong filter.
    await page.goto("/en/reports/sample?from=2030-01-01");
    await expect(
      page.getByText("Nothing matches these filters."),
    ).toBeVisible();
    await page.goto("/en/reports/sample?from=yesterday");
    await expect(
      page.getByText("A filter in this link is not valid."),
    ).toBeVisible();
    await page.goto("/km/reports/sample", { waitUntil: "networkidle" });
    await expect(foot).toHaveText(/សរុប/);
    await shot(page, "km-report-sample");
    await narrow(page);
    await expect(page.locator(".recharts-bar-rectangle path")).toHaveCount(10);
    await shot(page, "km-report-phone");

    // The printed page: every row, a repeated header and page numbers.
    await page.setViewportSize({ width: 1000, height: 1300 });
    for (const locale of ["en", "km"]) {
      await page.goto(`/${locale}/reports/sample/print`);
      await expect(page.locator("tbody tr")).toHaveCount(61);
      await expect(page.locator("aside, nav, button")).toHaveCount(0);
      await expect(page.locator("header")).toHaveText(/Rep <\/style> owner/);
      const pdf = await page.pdf({
        preferCSSPageSize: true,
        printBackground: true,
        ...(shots
          ? { path: path.join(shots, `${locale}-report-print.pdf`) }
          : {}),
      });
      const count = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g).length;
      assert.ok(count >= 2, String(count));
      await shot(page, locale + "-report-print");
    }
    await page.close();

    // Test 2: staff see four cards. The page, data, CSV and print say 403.
    const staff = await open("staff");
    await staff.goto("/en/reports", { waitUntil: "networkidle" });
    await expect(staff.locator("main li")).toHaveCount(4);
    await expect(cardsIn(staff, "tenants")).toHaveText(/Current Tenant List/);
    await expect(cardsIn(staff, "rooms")).toHaveCount(3);
    for (const key of ["monthly-billing", "sample"]) {
      const response = await staff.goto("/en/reports/" + key);
      assert.equal(response.status(), 403, key);
      await expect(
        staff.getByText("You do not have permission to open this report."),
      ).toBeVisible();
      for (const target of [
        `/api/v1/reports/${key}`,
        `/api/v1/reports/${key}/csv`,
        `/en/reports/${key}/print`,
      ])
        assert.equal((await staff.request.get(target)).status(), 403, target);
    }
    // Allowed, but not built yet.
    const soon = await staff.request.get("/api/v1/reports/vacant-rooms");
    assert.equal(soon.status(), 404);
    await staff.close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.kill();
  }
}

test("reports in the app", { timeout: 200000 }, () =>
  withTestDatabase(run, async () => {}),
);
