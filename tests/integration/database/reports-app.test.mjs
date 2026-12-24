import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import { hashPassword } from "../../../src/backend/auth/password.ts";
import { createRentalStore } from "../../../src/backend/database/rentals.ts";
import { moveIn } from "../../../src/backend/modules/assignments/assignment.move-in.ts";
import { setMaintenance } from "../../../src/backend/modules/rooms/room.actions.ts";
import { addDays, lastDayAfter } from "../../../src/shared/utils/contract.ts";
import { formatDay, localDate } from "../../../src/shared/utils/date.ts";
import { login, startApp } from "../../setup/app.mjs";
import { withTestDatabase } from "../../setup/database.mjs";

// The Reports page and the three room reports in the built app. Every record
// here lives in a throwaway database. Needs `pnpm build` first.
// SCREENSHOT_DIR keeps pictures of the screens.
const password = "synthetic report password";
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const today = localDate();
const ago = (days) => addDays(today, -days);
const day = (value) => new Date(value + "T00:00:00Z");
// Noon in Phnom Penh, so the day is the same everywhere.
const noon = (value) => new Date(value + "T05:00:00Z");
const key = () => crypto.randomUUID();
const query = (values) => "?" + new URLSearchParams(values);

async function setup(db) {
  const passwordHash = await hashPassword(password);
  const { organizationId } = await db.property.findUniqueOrThrow({
    where: { id: "default" },
  });
  const roles = Object.fromEntries(
    (await db.role.findMany()).map(({ code, id }) => [code, id]),
  );
  const user = (id, extra = {}) =>
    db.user.create({
      data: {
        id: "rep-" + id,
        name: "Rep " + id,
        email: `rep-${id}@example.test`,
        emailVerified: new Date(),
        passwordHash,
        ...extra,
      },
    });
  await user("owner");
  await user("nobody", {
    organizations: {
      create: {
        role: "owner",
        organization: { create: { name: "New business" } },
      },
    },
  });
  const property = (id, name, nameKm, extra = {}) =>
    db.property.create({
      data: {
        id,
        name,
        nameKm,
        organizationId,
        ownerId: "rep-owner",
        floors: { create: { id: id + "-floor", number: 1 } },
        ...extra,
      },
    });
  await property("big", "Big House", "ផ្ទះធំ");
  await property("small", "Small House", "ផ្ទះតូច");
  await property("many", "Many Rooms", null);
  await property("old", "Archived House", null, { archivedAt: new Date() });
  await db.membership.createMany({
    data: ["big", "small", "many", "old"].map((propertyId) => ({
      userId: "rep-owner",
      propertyId,
      roleId: roles.owner,
    })),
  });
  await user("staff", {
    memberships: { create: { propertyId: "big", roleId: roles.staff } },
  });
  await user("manager", {
    memberships: { create: { propertyId: "small", roleId: roles.manager } },
  });
  const type = await db.roomType.upsert({
    where: { name: "Studio" },
    update: {},
    create: { name: "Studio" },
  });
  const room = (propertyId, unit, rent, added, extra = {}) =>
    db.room.create({
      data: {
        id: propertyId + "-" + unit,
        floorId: propertyId + "-floor",
        roomTypeId: type.id,
        unit,
        rent,
        capacity: 2,
        createdAt: noon(added),
        ...extra,
      },
    });
  // Opening and closing a contract also opens and closes its assignment.
  const stay = async (roomId, name, start, options = {}) => {
    const { nameKm, tenantId, end = null, rent = 100, from } = options;
    const contract = await db.contract.create({
      data: {
        roomId,
        rent,
        startDate: day(start),
        endDate: end && day(end),
        status: "active",
        createdById: "rep-owner",
        renewedFromId: from,
        tenants: {
          create: {
            isPrimary: true,
            tenant: tenantId
              ? { connect: { id: tenantId } }
              : { create: { name, nameKm } },
          },
        },
      },
      include: { tenants: true },
    });
    return { id: contract.id, tenantId: contract.tenants[0].tenantId };
  };
  const leave = (id, on, status = "terminated") =>
    db.contract.update({
      where: { id },
      data: { status, endDate: day(on), movedOutOn: day(on) },
    });
  return { room, stay, leave };
}

async function run(db, url) {
  const { room, stay, leave } = await setup(db);
  const { origin, server } = await startApp(url, 3178);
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
          path: path.join(shots, `test-${name}.png`),
          fullPage: true,
        });
    };
    const reader = (page) => ({
      status: async (report, values = {}) =>
        (
          await page.request.get("/api/v1/reports/" + report + query(values))
        ).status(),
      read: async (report, values = {}) => {
        const answer = await page.request.get(
          "/api/v1/reports/" + report + query(values),
        );
        assert.equal(answer.status(), 200, report + query(values));
        const view = await answer.json();
        return {
          ...view,
          card: (label) =>
            view.cards.find((card) => card.label.en === label).value,
        };
      },
      csv: async (report, values = {}) => {
        const answer = await page.request.get(
          `/api/v1/reports/${report}/csv` + query(values),
        );
        assert.equal(answer.status(), 200);
        const bytes = await answer.body();
        assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
        return new TextDecoder("utf-8", { fatal: true })
          .decode(bytes)
          .trimEnd()
          .split("\r\n")
          .map((line) => line.split(","));
      },
    });
    const vacant = "vacant-rooms";
    const occupancy = "room-occupancy";
    const history = "room-assignment-history";

    // 1. No records at all: each report shows its own empty state.
    const nobody = await open("nobody");
    for (const [report, message] of [
      [vacant, "No vacant rooms. Every room is occupied or in maintenance."],
      [occupancy, "No properties yet."],
      [history, "No records for these filters."],
    ]) {
      const answer = await nobody.goto("/en/reports/" + report, {
        waitUntil: "networkidle",
      });
      assert.equal(answer.status(), 200);
      await expect(nobody.getByText(message)).toBeVisible();
      await expect(nobody.locator("table")).toHaveCount(0);
      if (report === occupancy)
        await expect(
          nobody.getByRole("link", { name: "Add property" }),
        ).toHaveAttribute("href", "/en/settings/properties?new=1");
      if (report === history)
        await expect(
          nobody.getByRole("link", { name: "Clear filters" }),
        ).toHaveCount(2);
    }
    await nobody.close();

    const page = await open("owner");
    const { status, read, csv } = reader(page);
    // A property without rooms has no percentage, and totals still work.
    let view = await read(occupancy, { propertyId: "big" });
    assert.deepEqual(
      [view.rows[0].rooms, view.rows[0].occupancy, view.totals.occupancy],
      ["0", null, null],
    );

    // 2 and 3. Maintenance is left out; a new room counts from its added day.
    await room("big", "101", 90, ago(100));
    await room("big", "102", 90, ago(100), { maintenance: true });
    await room("big", "103", 120, ago(400));
    await room("big", "104", 60, ago(400));
    await room("big", "105", 60, ago(400), { archivedAt: new Date() });
    await room("small", "1", 200, ago(300));
    await room("old", "1", 200, ago(300));
    // Without an exchange rate a rent in riel is not guessed.
    await room("small", "2", 400000, ago(2), { currency: "KHR" });
    const first = await stay("big-104", "Sok Dara", ago(200), {
      nameKm: "សុខ ដារ៉ា",
      end: lastDayAfter(ago(200), 12),
      rent: 60,
    });
    await stay("small-1", "Ly Bopha", ago(40), { rent: 250 });

    view = await read(vacant, { propertyId: "big" });
    assert.deepEqual(
      view.rows.map((row) => [row.room, row.emptySince, row.days, row.lost]),
      [
        ["103", ago(400), "400", "160000"],
        ["101", ago(100), "100", "30000"],
      ],
    );
    assert.deepEqual(
      [view.totals.rent, view.totals.lost, view.totalCount.en],
      ["21000", "190000", "2 rooms"],
    );
    assert.equal(view.card("Average days empty"), "250");
    assert.equal(view.card("Empty over 90 days"), "2");
    view = await read(vacant, { propertyId: "small" });
    assert.equal(view.rows[0].rent, null);
    assert.match(view.notes[0].en, /^1 rents in riel/);
    await db.exchangeRate.create({
      data: {
        base: "USD",
        quote: "KHR",
        rate: 4000,
        effectiveDate: day(ago(5)),
      },
    });
    view = await read(vacant, { propertyId: "small" });
    assert.equal(view.rows[0].rent, "10000");
    assert.deepEqual(view.notes, []);
    await db.room.update({
      where: { id: "small-2" },
      data: { archivedAt: new Date() },
    });

    // 5. One of four rooms and one of one: 2 of 5, not the average of 25% and
    // 100%. A contract above the listed rent is shown as it is.
    view = await read(occupancy);
    const figures = Object.fromEntries(view.rows.map((row) => [row.id, row]));
    assert.deepEqual(Object.keys(figures).sort(), ["big", "many", "small"]);
    assert.deepEqual(
      [figures.big.occupancy, figures.small.occupancy, figures.many.occupancy],
      ["25", "100", null],
    );
    assert.equal(view.totals.occupancy, "40");
    assert.equal(view.card("Occupancy"), "40");
    assert.equal(view.card("Occupied / all rooms"), "2 / 5");
    assert.deepEqual(
      [figures.small.fullRent, figures.small.currentRent],
      ["20000", "25000"],
    );
    assert.deepEqual(
      [figures.big.available, figures.big.maintenance, view.totals.fullRent],
      ["2", "1", "56000"],
    );
    assert.equal(view.card("Rent missing from empty rooms"), "25000");

    // Status changes are stored with their time and user, and the day a room
    // came back from maintenance counts.
    const actor = { userId: "rep-owner", propertyIds: ["big"] };
    await setMaintenance(db, actor, "big-103", true);
    await setMaintenance(db, actor, "big-103", false);
    const changes = (roomId) =>
      db.roomStatusHistory.findMany({
        where: { roomId },
        orderBy: { changedAt: "asc" },
      });
    assert.deepEqual(
      (await changes("big-103")).map((row) => [
        row.oldStatus,
        row.newStatus,
        row.changedById,
      ]),
      [
        ["available", "maintenance", "rep-owner"],
        ["maintenance", "available", "rep-owner"],
      ],
    );
    view = await read(vacant, { propertyId: "big" });
    assert.equal(view.rows.find((row) => row.room === "103").emptySince, today);

    // 4. Moving in takes the room off the list and adds one to Occupied.
    await db.meter.createMany({
      data: ["electricity", "water"].map((utility) => ({
        roomId: "big-103",
        utility,
        serial: "REP-" + utility,
        installedOn: day(ago(10)),
      })),
    });
    await moveIn(
      db,
      actor,
      {
        requestKey: key(),
        roomId: "big-103",
        tenantId: "",
        name: "Kim Sophea",
        nameKm: "គឹម សុភា",
        phone: "",
        startDate: today,
        months: 3,
        people: 1,
        rent: "120",
        deposit: "",
        advance: "",
        method: "cash",
        electricity: "1",
        water: "1",
      },
      today,
    );
    view = await read(vacant, { propertyId: "big" });
    assert.deepEqual(
      view.rows.map((row) => row.room),
      ["101"],
    );
    view = await read(occupancy, { propertyId: "big" });
    assert.equal(view.totals.occupied, "2");
    assert.equal((await changes("big-103")).at(-1).newStatus, "occupied");

    // 6. A transfer is one row and one action. The old room is empty from the
    // day after.
    await leave(first.id, ago(20), "transferred");
    const second = await stay("big-101", "", ago(20), {
      tenantId: first.tenantId,
      from: first.id,
      end: lastDayAfter(ago(200), 12),
      rent: 90,
    });
    const dates = { propertyId: "big", from: ago(200), to: today };
    view = await read(history, dates);
    const shown = (row) => [row.action, row.date, row.fromRoom, row.room];
    assert.deepEqual(view.rows.map(shown), [
      ["move_in", today, null, "103"],
      ["transfer", ago(20), "104", "101"],
      ["move_in", ago(200), null, "104"],
    ]);
    assert.deepEqual(
      view.cards.map((card) => card.value),
      ["3", "2", "0", "1"],
    );
    assert.equal(view.rows[2].months, "12");
    // The cards do not follow the action filter.
    view = await read(history, { ...dates, action: "transfer" });
    assert.equal(view.total, 1);
    assert.equal(view.card("Total actions"), "3");
    view = await read(vacant, { propertyId: "big" });
    assert.deepEqual(
      view.rows.map((row) => [row.room, row.emptySince]),
      [["104", ago(19)]],
    );

    // Moving out: the stay is counted from the first room. A past tenant stays
    // in the history and links to their ledger.
    await createRentalStore(db).changeTenant(
      {
        where: { id: "big-101", tenant: "Sok Dara" },
        data: { tenant: "" },
      },
      ["big"],
      "rep-staff",
    );
    view = await read(history, dates);
    const out = view.rows.find((row) => row.action === "move_out");
    assert.deepEqual([out.date, out.user], [today, "Rep staff"]);
    assert.equal(out.tenantHref, `/tenants/${second.tenantId}/ledger`);
    assert.ok(["6", "7"].includes(out.months));
    // The first contract still shows the length that was agreed.
    assert.equal(view.rows.find((row) => row.date === ago(200)).months, "12");

    // 7. The From date and the To date both count.
    for (const [from, to, total] of [
      [ago(200), ago(200), 1],
      [ago(200), ago(20), 2],
      [ago(199), ago(21), 0],
      [ago(20), ago(20), 1],
    ])
      assert.equal(
        (await read(history, { propertyId: "big", from, to })).total,
        total,
        from + " " + to,
      );
    assert.equal(await status(history, { from: today, to: ago(1) }), 400);
    await page.goto(
      `/en/reports/${history}` + query({ from: today, to: ago(1) }),
    );
    await expect(
      page.getByText("The From date must not be after the To date."),
    ).toBeVisible();

    // 8. Totals and CSV hold every row, not only the page.
    for (let index = 1; index <= 30; index++) {
      await room("many", String(index), 100 + index, ago(index));
      const { id } = await stay("many-" + index, "Past " + index, ago(300), {
        end: ago(200),
      });
      await leave(id, ago(200 + index));
    }
    view = await read(vacant, { propertyId: "many" });
    assert.deepEqual(
      [view.rows.length, view.total, view.totals.rent],
      [25, 30, "346500"],
    );
    assert.equal(
      (await read(vacant, { propertyId: "many", page: "2" })).rows.length,
      5,
    );
    let lines = await csv(vacant, { propertyId: "many", locale: "en" });
    assert.equal(lines.length, 31);
    assert.equal(
      lines.slice(1).reduce((sum, line) => sum + Number(line[4]), 0),
      3465,
    );
    lines = await csv(history, {
      propertyId: "many",
      from: ago(400),
      to: today,
      locale: "en",
    });
    assert.equal(lines.length, 61);
    lines = await csv(history, { ...dates, locale: "km" });
    assert.ok(lines.some((line) => line.includes("សុខ ដារ៉ា")));
    assert.ok(lines.some((line) => line.includes("104 → 101")));

    // 9. Another property's address, page, CSV or print shows nothing.
    const manager = await open("manager");
    const other = reader(manager);
    for (const report of [vacant, occupancy, history]) {
      assert.equal(await other.status(report, { propertyId: "big" }), 404);
      for (const target of [
        `/api/v1/reports/${report}/csv`,
        `/en/reports/${report}/print`,
      ])
        assert.equal(
          (
            await manager.request.get(target + query({ propertyId: "big" }))
          ).status(),
          404,
          target,
        );
      const own = await other.read(report);
      assert.deepEqual(
        own.options.properties.map((row) => row.id),
        ["small"],
      );
      assert.ok(own.rows.every((row) => row.property === "Small House"));
    }
    await manager.close();
    assert.equal(await status(vacant, { propertyId: "old" }), 404);

    // The Reports page: 13 cards, three of them open.
    await page.goto("/en/reports", { waitUntil: "networkidle" });
    await expect(page.locator("main section")).toHaveCount(4);
    await expect(page.locator("main li")).toHaveCount(13);
    await expect(page.getByText("Coming soon")).toHaveCount(10);
    await expect(page.locator("main li a")).toHaveCount(3);
    await expect(page.getByText("Sample")).toHaveCount(0);

    // The buttons keep the property, and a refresh keeps the filters.
    await page.goto(`/en/reports/${vacant}?propertyId=big`);
    await page
      .getByRole("link", { name: "Room Occupancy Report", exact: true })
      .click();
    await page.waitForURL(`**/${occupancy}?propertyId=big`);
    await page
      .getByRole("link", { name: "Room Assignment History", exact: true })
      .click();
    await page.waitForURL(`**/${history}?propertyId=big`);
    await page.locator("[name=action]").selectOption("transfer");
    await page.locator("[name=from]").fill(ago(200));
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL("**action=transfer**");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("[name=action]")).toHaveValue("transfer");
    await expect(page.locator("[name=from]")).toHaveValue(ago(200));
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toHaveText(/Rent \$60\.00 → \$90\.00/);
    // One property is chosen, so its column is not needed.
    await expect(page.locator("thead th")).toHaveCount(6);

    for (const locale of ["en", "km"])
      for (const report of [vacant, occupancy, history]) {
        await page.setViewportSize({ width: 1440, height: 900 });
        const from = report === history ? query({ from: ago(300) }) : "";
        await page.goto(`/${locale}/reports/${report}${from}`, {
          waitUntil: "networkidle",
        });
        if (report === occupancy)
          await expect(page.locator("[data-series]")).toHaveCount(5);
        if (report === vacant)
          await expect(page.locator("tbody a").first()).toHaveAttribute(
            "href",
            new RegExp(`^/${locale}/rooms/`),
          );
        await shot(page, `${locale}-${report}`);
        await page.setViewportSize({ width: 375, height: 800 });
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth - window.innerWidth,
            ),
          )
          .toBeLessThanOrEqual(0);
      }
    await shot(page, "km-history-phone");

    // Printing: every row, no menu, page numbers and a repeated header.
    await page.goto(
      `/en/reports/${history}/print` +
        query({ propertyId: "many", from: ago(400) }),
    );
    await expect(page.locator("tbody tr")).toHaveCount(60);
    await expect(page.locator("aside, nav, button")).toHaveCount(0);
    await expect(page.locator("dl")).toHaveText(/Many Rooms/);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    assert.ok(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g).length >= 2);
    await page.goto(`/en/reports/${vacant}/print?propertyId=big`);
    await expect(page.locator("tbody")).toHaveText(
      new RegExp(formatDay(ago(19), "en")),
    );
    await page.close();

    // Staff open the room reports, and nothing else says anything but 403.
    const staff = await open("staff");
    await staff.goto("/en/reports", { waitUntil: "networkidle" });
    await expect(staff.locator("main li")).toHaveCount(4);
    assert.equal((await reader(staff).read(vacant)).total, 2);
    // A link they could not follow is left out.
    const seen = await reader(staff).read(history, { from: ago(300) });
    assert.equal(
      seen.rows.find((row) => row.action === "move_out").tenantHref,
      null,
    );
    const denied = await staff.goto("/en/reports/monthly-billing");
    assert.equal(denied.status(), 403);
    for (const target of [
      "/api/v1/reports/monthly-billing",
      "/api/v1/reports/monthly-billing/csv",
      "/en/reports/monthly-billing/print",
    ])
      assert.equal((await staff.request.get(target)).status(), 403, target);
    await staff.close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.kill();
  }
}

test("room reports in the app", { timeout: 240000 }, () =>
  withTestDatabase(run, async () => {}),
);
