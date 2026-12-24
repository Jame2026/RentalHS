import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import {
  seedRoomAssignments,
  seedToday,
} from "../../../prisma/seeds/room-assignments.seed.ts";
import { hashPassword } from "../../../src/backend/auth/password.ts";
import { login, startApp } from "../../setup/app.mjs";
import { withTestDatabase } from "../../setup/database.mjs";

// Room Assignments in the built app, in both languages and on a phone: move
// in, transfer, move out, repairs, history, and what staff may do.
// Needs `pnpm build` first. SCREENSHOT_DIR keeps pictures of each screen.
const password = "synthetic residence password";
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const words = (lang) =>
  Object.assign(
    {},
    ...["assignments", "contracts", "shell"].map((name) =>
      JSON.parse(readFileSync(`messages/${lang}/${name}.json`, "utf8")),
    ),
  );
const km = words("km");

async function seed(db) {
  const passwordHash = await hashPassword(password);
  const owner = { id: "default-owner", organizationId: "org-default-owner" };
  const { propertyId } = await seedRoomAssignments(db, owner);
  for (const code of ["owner", "manager", "staff"]) {
    const role = await db.role.findUniqueOrThrow({ where: { code } });
    await db.user.create({
      data: {
        id: "asn-" + code,
        name: "Asn " + code,
        email: `asn-${code}@example.test`,
        emailVerified: new Date(),
        passwordHash,
        memberships: { create: { propertyId, roleId: role.id } },
      },
    });
  }
  return propertyId;
}

async function run(db, url) {
  const propertyId = await seed(db);
  const { origin, server } = await startApp(url, 3176);
  const browser = await chromium.launch();
  try {
    const errors = [];
    const open = async (code, viewport = { width: 1440, height: 900 }) => {
      const page = await browser.newPage({ baseURL: origin, viewport });
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (entry) => {
        if (
          entry.type() === "error" &&
          /MISSING_MESSAGE|hydrat/i.test(entry.text())
        )
          errors.push(entry.text());
      });
      await login(page, `asn-${code}@example.test`, password);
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
    const overflow = (page) =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
    const page = await open("manager");
    const button = (name, exact = true) =>
      page.getByRole("button", { name, exact });
    const panel = page.getByRole("region", { name: /^Room \d+/ });
    const summary = page.getByRole("region", { name: "Summary" });
    const row = (label) => summary.locator("dl > div", { hasText: label });
    const confirm = button("Confirm");
    const saved = page.getByText("Saved.", { exact: true });

    await page.goto("/en/room-assignments", { waitUntil: "networkidle" });
    await expect(
      page.getByText(/^HG Residence, Toul Kork · Today: /),
    ).toBeVisible();
    await expect(button("All 9")).toBeVisible();
    await expect(button("Occupied 6")).toBeVisible();
    await expect(button("Available 2")).toBeVisible();
    const floor1 = page.getByRole("button", { name: /^Floor 1/ });
    await expect(floor1).toHaveText(/Occupied 3 · Available 1/);
    await button("Room 101").click();
    await expect(panel.getByText("Kim Sophea")).toBeVisible();
    await expect(panel.getByText("$120.00", { exact: true })).toBeVisible();
    await shot(page, "en-room-assignments");

    // The calendar shows the same rooms as bars, and a click opens the panel.
    await button("Calendar").click();
    const bars = page.getByRole("button", { name: /^Room \d+: / });
    await expect(bars).toHaveCount(9);
    await page
      .getByRole("button", { name: /^Room 201: Ly Bopha · Mar 15, 2026 – / })
      .click();
    await expect(panel.getByText("Ly Bopha")).toBeVisible();
    await shot(page, "en-calendar");
    await button("Maintenance 1").click();
    await expect(bars).toHaveCount(1);
    await button("All 9").click();
    await button("List").click();

    // Test 2: only floor 3, with room 302, and the totals of the whole floor.
    await button("Maintenance 1").click();
    await expect(page.getByRole("button", { name: /^Floor/ })).toHaveCount(1);
    await expect(page.getByRole("button", { name: /^Floor 3/ })).toHaveText(
      /Occupied 1 · Maintenance 1/,
    );
    await expect(page.getByRole("button", { name: /^Room \d/ })).toHaveCount(1);
    await expect(button("Room 302")).toBeVisible();
    await shot(page, "en-filter-maintenance");
    await button("All 9").click();

    // A closed floor stays closed on the next visit.
    await floor1.click();
    await expect(button("Room 101")).toBeHidden();
    await page.reload({ waitUntil: "networkidle" });
    await expect(floor1).toHaveAttribute("aria-expanded", "false");
    await floor1.click();

    // Tests 3 and 4.
    await button("Room 104").click();
    await panel.getByRole("button", { name: "Move in" }).click();
    await page
      .getByLabel("Tenant", { exact: true })
      .selectOption({ label: "Meas Rithy" });
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Starting electricity reading").fill("600");
    await page.getByLabel("Starting water reading").fill("88");
    await expect(page.getByText("It cannot be lower than 642.")).toBeVisible();
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Starting electricity reading").fill("642");
    await expect(row("Pay today")).toHaveText(/\$160\.00/);
    await expect(confirm).toBeEnabled();
    await shot(page, "en-move-in");
    await confirm.dblclick();
    await expect(saved).toBeVisible();
    await expect(button("Occupied 7")).toBeVisible();
    await expect(panel.getByText("Meas Rithy")).toBeVisible();
    assert.equal(
      await db.contract.count({
        where: { room: { unit: "104" }, status: "active" },
      }),
      1,
    );

    // Test 8 with the room that is left, once it holds one person only.
    await db.room.updateMany({ where: { unit: "203" }, data: { capacity: 1 } });
    await page.reload({ waitUntil: "networkidle" });
    await button("Room 201").click();
    await button("Transfer").click();
    await page.getByLabel("New room").selectOption({ index: 1 });
    await expect(page.getByText(/^This room allows 1 at most/)).toBeVisible();
    await expect(confirm).toBeDisabled();
    await shot(page, "en-transfer-blocked");
    await button("Cancel").click();
    await db.room.updateMany({ where: { unit: "203" }, data: { capacity: 2 } });

    // Test 7.
    await page.reload({ waitUntil: "networkidle" });
    await button("Room 101").click();
    await button("Transfer").click();
    await page.getByLabel("New room").selectOption({ index: 1 });
    await page.getByLabel("Final electricity reading").fill("1338");
    await page.getByLabel("Final water reading").fill("311");
    await page.getByLabel("Starting electricity reading").fill("1915");
    await page.getByLabel("Starting water reading").fill("240");
    await expect(row("Last electricity and water")).toHaveText(/\$3\.50/);
    await expect(row("Rent").first()).toHaveText(/\$120\.00 → \$130\.00/);
    await expect(row("Deposit to add")).toHaveText(/\$10\.00/);
    await expect(confirm).toBeEnabled();
    await shot(page, "en-transfer");
    await confirm.click();
    await expect(saved).toBeVisible();
    await expect(panel.getByText("Kim Sophea")).toBeVisible();
    await expect(page.getByText("Kim Sophea · Room 101 → 203")).toBeVisible();

    // Test 5, up to Confirm, then the same form from the contract page.
    await button("Room 103").click();
    await button("Move out").click();
    await page.getByLabel("Final electricity reading").fill("130");
    await page.getByLabel("Final water reading").fill("21");
    await expect(row("Last electricity and water")).toHaveText(/\$16\.00/);
    if (today() === seedToday)
      await expect(row("Refund to tenant")).toHaveText(/\$64\.00/);
    await expect(confirm).toBeEnabled();
    await shot(page, "en-move-out");
    await button("Cancel").click();
    await page.getByRole("link", { name: "View contract" }).click();
    await page.getByRole("link", { name: "Checkout" }).click();
    await page.waitForURL("**/checkout");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Final electricity reading").fill("130");
    await page.getByLabel("Final water reading").fill("21");
    await page.getByLabel("Status after move-out").selectOption("maintenance");
    await shot(page, "en-contract-checkout");
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(page.getByRole("link", { name: /^Contract / })).toBeVisible();

    // The transferred contract says where the tenant went.
    const old = await db.contract.findFirstOrThrow({
      where: { status: "transferred", room: { unit: "101" } },
    });
    await page.goto("/en/contracts/" + old.id);
    await expect(page.getByText(/^Transferred to /)).toBeVisible();

    // Repairs start and finish.
    await page.goto("/en/room-assignments", { waitUntil: "networkidle" });
    await button("Room 103").click();
    await button("Mark as available").click();
    await confirm.click();
    await expect(saved).toBeVisible();
    await expect(panel.getByText("Available", { exact: true })).toBeVisible();

    // The whole history, with filters.
    await page.getByRole("link", { name: "View all" }).click();
    await page.waitForURL("**/history?**");
    await page.waitForLoadState("networkidle");
    const events = page.locator("main li").filter({ hasText: "· Room" });
    // Seven stays in the seed, one of them a transfer, and three changes here.
    await expect(events).toHaveCount(10);
    await page.getByLabel("Action").selectOption("move_out");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL("**action=move_out**");
    await expect(events).toHaveCount(1);
    await expect(events).toHaveText(/Sok Dara · Room 103/);
    await shot(page, "en-history");

    // Khmer, then a phone where the panel is below the floors.
    await page.goto("/km/room-assignments", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { level: 1, name: "ការចាត់បន្ទប់" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^ជាន់ទី 1/ })).toBeVisible();
    await button("បន្ទប់ 102").click();
    await expect(page.locator("main dt", { hasText: "ប្រាក់កក់" })).toBeVisible();
    await shot(page, "km-room-assignments");
    await button("បន្ទប់ 101").click();
    await page
      .getByRole("region", { name: "បន្ទប់ 101" })
      .getByRole("button", { name: km.asnMoveIn })
      .click();
    await expect(page.getByText("បង់ថ្ងៃនេះ")).toBeVisible();
    await shot(page, "km-move-in");
    await button("បន្ទប់ 102").click();
    await button("ចាកចេញ").click();
    await page.getByLabel(km.asnFinal_electricity).fill("២២៥០");
    await page.getByLabel(km.asnFinal_water).fill("428");
    await expect(page.getByText("សងអ្នកជួលវិញ")).toBeVisible();
    await shot(page, "km-move-out");
    await button(km.asnViewCalendar).click();
    await shot(page, "km-calendar");
    await page.setViewportSize({ width: 375, height: 800 });
    // The menu slides away first.
    await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
    await shot(page, "km-calendar-phone");
    for (const lang of ["km", "en"]) {
      await page.goto(`/${lang}/room-assignments`, {
        waitUntil: "networkidle",
      });
      const room = page.getByRole("button", { name: /^(Room|បន្ទប់) 301$/ });
      await room.click();
      const box = page.getByRole("region", { name: /^(Room|បន្ទប់) 301/ });
      await expect(box).toBeInViewport();
      const top = async (target) =>
        target.evaluate((node) => node.getBoundingClientRect().top + scrollY);
      assert.ok((await top(box)) > (await top(room)));
      assert.ok((await overflow(page)) <= 0);
      await shot(page, lang + "-phone");
    }
    await page.close();

    // Staff only look. The endpoints refuse them as well.
    const staff = await open("staff");
    await staff.goto("/en/room-assignments", { waitUntil: "networkidle" });
    await staff.getByRole("button", { name: "Room 203", exact: true }).click();
    await expect(staff.getByRole("region", { name: "Room 203" })).toBeVisible();
    for (const name of ["Move in", "Transfer", "Move out", "Maintenance"])
      await expect(
        staff.getByRole("button", { name, exact: true }),
      ).toHaveCount(0);
    const stay = await db.roomAssignment.findFirstOrThrow({
      where: { status: "active", room: { unit: "203" } },
    });
    for (const url of [
      "/api/v1/room-assignments",
      `/api/v1/room-assignments/${stay.id}/transfer`,
      `/api/v1/room-assignments/${stay.id}/transfer/preview`,
    ]) {
      const answer = await staff.request.post(url, {
        headers: { origin },
        data: {},
      });
      assert.equal(answer.status(), 403, url);
    }
    const other = await staff.request.get(
      "/api/v1/room-assignments?propertyId=default",
    );
    assert.equal(other.status(), 404);
    await staff.close();
    assert.ok(propertyId);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.kill();
  }
}

const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Phnom_Penh" }).format(
    new Date(),
  );

test("room assignments in the app", { timeout: 240000 }, () =>
  withTestDatabase(run, async () => {}),
);
