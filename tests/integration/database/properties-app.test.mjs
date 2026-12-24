import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import ExcelJS from "exceljs";
import { login, startApp } from "../../setup/app.mjs";
import { propertyInput } from "../../fixtures/property.ts";
import { withTestDatabase } from "../../setup/database.mjs";
import { hashPassword } from "../../../src/backend/auth/password.ts";

// The built app over HTTP and in a browser: who may do what, and adding,
// blocking, archiving and restoring from the page. Needs `pnpm build` first.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const password = "synthetic property password";

async function seed(db) {
  const passwordHash = await hashPassword(password);
  for (const code of ["owner", "manager", "staff"]) {
    const role = await db.role.findUniqueOrThrow({ where: { code } });
    await db.user.create({
      data: {
        id: "app-" + code,
        name: "App " + code,
        email: code + "@example.test",
        emailVerified: new Date(),
        passwordHash,
        memberships: { create: { propertyId: "default", roleId: role.id } },
      },
    });
  }
  await db.property.create({
    data: {
      id: "other",
      name: "Other",
      ownerId: "default-owner",
      organizationId: "org-default-owner",
      floors: { create: { id: "other-floor", number: 1 } },
    },
  });
  await db.room.create({
    data: { id: "theirs", unit: "T1", rent: 100, floorId: "other-floor" },
  });
  await db.room.create({
    data: {
      id: "mine",
      unit: "M1",
      rent: 200,
      floorId: "default-floor",
      contracts: {
        create: {
          id: "lease",
          status: "active",
          startDate: new Date("2026-12-01T00:00:00Z"),
          rent: 180,
          tenants: {
            create: { isPrimary: true, tenant: { create: { name: "Sok A" } } },
          },
        },
      },
    },
  });
}

async function access({ owner, manager, staff }, db) {
  const api = "/api/v1/properties";
  const status = async (response) => (await response).status();
  for (const page of [owner, manager, staff]) {
    const list = await (await page.request.get(api)).json();
    assert.deepEqual(
      list.rows.map((row) => row.id),
      ["default"],
    );
    assert.equal(await status(page.request.get(api + "/other")), 404);
    assert.equal(await status(page.request.get("/api/v1/rooms/theirs")), 404);
  }
  const read = async (page) =>
    (await page.request.get(api + "/default")).json();
  const [full, managed, limited] = [
    await read(owner),
    await read(manager),
    await read(staff),
  ];
  assert.deepEqual(full.can, {
    addRoom: true,
    edit: true,
    billing: true,
    archive: true,
  });
  assert.deepEqual(managed.can, {
    addRoom: true,
    edit: true,
    billing: false,
    archive: false,
  });
  assert.deepEqual(limited.can, {
    addRoom: false,
    edit: false,
    billing: false,
    archive: false,
  });
  assert.ok(managed.profile.billing);
  assert.equal(limited.profile.billing, null);
  assert.deepEqual(full.rentRoll, [{ currency: "USD", totalMinor: "20000" }]);
  assert.equal(full.rooms[0].contractRent.minor, "18000");
  // Staff see no totals and no agreed rent.
  assert.equal(limited.rentRoll, null);
  assert.equal(limited.rooms[0].contractRent, null);

  const fields = propertyInput({ name: "New", floors: "1" });
  const type = await db.roomType.findFirstOrThrow();
  const room = {
    propertyId: "default",
    unit: "X1",
    floor: "1",
    roomTypeId: type.id,
    capacity: "2",
    rent: "100",
    currency: "USD",
    electricityMeter: "",
    waterMeter: "",
    notes: "",
    tenant: "",
  };
  const edit = { ...fields, code: "PROP-001", version: full.version };
  for (const [page, method, path, data, expected] of [
    [manager, "post", api, fields, 403],
    [staff, "post", api, fields, 403],
    [manager, "post", api + "/default/archive", {}, 403],
    [staff, "post", api + "/default/restore", {}, 403],
    [staff, "patch", api + "/default", edit, 403],
    // Managers may edit, but not the rates or the account tenants pay to.
    [manager, "patch", api + "/default", edit, 403],
    [staff, "post", "/api/v1/rooms", room, 403],
    [staff, "patch", "/api/v1/rooms/mine/maintenance", {}, 403],
    [staff, "patch", "/api/v1/rooms/mine", {}, 403],
    [staff, "delete", "/api/v1/rooms/mine", {}, 403],
    [owner, "delete", "/api/v1/rooms/theirs", {}, 404],
    [owner, "delete", "/api/v1/rooms/mine", {}, 409],
    [owner, "patch", "/api/v1/rooms/mine", { rent: 5 }, 400],
    [owner, "post", api + "/other/archive", {}, 404],
    [owner, "patch", api + "/other", edit, 404],
    [owner, "post", "/api/v1/rooms", { ...room, propertyId: "other" }, 404],
    [owner, "post", api + "/default/archive", {}, 409],
    [owner, "post", api, { ...fields, floors: "0" }, 400],
    [manager, "post", "/api/v1/rooms", { ...room, rent: 5 }, 400],
  ])
    assert.equal(
      await status(page.request[method](path, { data })),
      expected,
      path,
    );
  const upload = (page, kind, title = "") =>
    status(
      page.request.post(api + "/default/files", {
        multipart: {
          kind,
          title,
          expiresOn: "",
          file: { name: "a.png", mimeType: "image/png", buffer: png },
        },
      }),
    );
  assert.equal(await upload(staff, "gallery"), 403);
  assert.equal(await upload(manager, "payment_qr"), 403);
  assert.equal(await upload(owner, "legal"), 400);
  assert.equal(await upload(manager, "legal", "Licence"), 200);
  assert.equal(await upload(owner, "payment_qr"), 200);
  const { files } = await read(owner);
  const path = (kind) =>
    `${api}/default/files/${files.find((file) => file.kind === kind).id}`;
  assert.equal(await status(staff.request.get(path("legal"))), 404);
  const seen = await staff.request.get(path("payment_qr"));
  assert.deepEqual(await seen.body(), png);
  assert.equal(seen.headers()["cache-control"], "private, no-store");
  assert.equal(await status(manager.request.delete(path("payment_qr"))), 403);
  assert.equal(await status(owner.request.delete(path("payment_qr"))), 200);
  assert.equal(await db.property.count(), 2);
  assert.equal(await db.room.count(), 2);
}

async function importSettings({ owner, staff, manager }, db) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile("docs/templates/RHMS-Property-v4.xlsx");
  const input = propertyInput({
    code: "SR-01",
    ownerPhone: "0012345678",
    managerEmail: "manager@example.test",
  });
  input.billing.accountNumber = "000012";
  const sheet = book.getWorksheet("Property");
  book.getWorksheet("Mapping").eachRow((row, i) => {
    if (i === 1) return;
    const [group, field] = row.getCell(1).text.split(".");
    const value = field ? input[group][field] : input[group];
    if (typeof value === "string")
      sheet.getCell(row.getCell(2).text).value = value;
  });
  const upload = async (page, workbook) =>
    page.request.post("/api/properties/import", {
      multipart: {
        file: {
          name: "property.xlsx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: await workbook.xlsx.writeBuffer(),
        },
      },
    });
  assert.equal((await upload(manager, book)).status(), 403);
  const created = await upload(owner, book);
  assert.equal(created.status(), 201);
  const { id } = await created.json();
  assert.equal(
    (await db.property.findUniqueOrThrow({ where: { id } })).managerEmail,
    "manager@example.test",
  );
  const url = "/api/properties/" + id;
  assert.equal((await staff.request.get(url + "/export")).status(), 404);
  const download = await owner.request.get(url + "/export");
  assert.equal(download.status(), 200);
  await book.xlsx.load(await download.body());
  book.getWorksheet("Mapping").eachRow((row) => {
    if (row.getCell(1).text === "billing.waterRate")
      book.getWorksheet("Property").getCell(row.getCell(2).text).value =
        "0.1234";
  });
  const updated = await upload(owner, book);
  assert.equal(updated.status(), 200);
  assert.equal((await updated.json()).id, id);
  const record = await (await owner.request.get(url)).json();
  assert.equal(record.billing.waterRate, "0.1234");
  assert.equal(record.billing.accountNumber, "000012");
  assert.equal(record.ownerPhone, "0012345678");
  assert.equal(await db.property.count({ where: { code: "SR-01" } }), 1);
}

async function settingsUpdates({ owner: page, staff }, db) {
  await page.goto("/en/settings/properties?new=1");
  const form = page.locator("main form");
  const field = (name) => form.locator(`[name="${name}"]`);
  const save = form.getByRole("button", { name: "Save Settings" });
  const submit = async (method, path, status) => {
    const response = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === path && r.request().method() === method,
    );
    await save.click();
    const result = await response;
    assert.equal(result.status(), status);
    return result.json();
  };
  for (const [name, value] of Object.entries({
    name: "AAA Settings House",
    address: "12 Test Street",
    district: "Test District",
    province: "Phnom Penh",
    ownerName: "Test Owner",
    ownerPhone: "012345678",
    "billing.accountNumber": "000123",
    "billing.waterRate": "0.1256",
    "billing.electricityRate": "0.25",
    "billing.dueDay": "31",
  }))
    await field(name).fill(value);
  // A new property starts blank, so its choices are made too.
  await field("floors").fill("1");
  await field("country").fill("Cambodia");
  for (const [name, value] of Object.entries({
    type: "room_rental",
    status: "active",
    "billing.currency": "USD",
    "billing.waterBasis": "metered",
  }))
    await field(name).selectOption(value);
  const { id, sample } = await submit("POST", "/api/properties", 201);
  assert.equal(sample, false);
  await page.waitForURL((url) => url.searchParams.get("id") === id);
  const api = "/api/properties/" + id;
  const read = async () => (await page.request.get(api)).json();
  const { id: storedId, ...first } = await read();
  assert.equal(storedId, id);
  assert.equal(first.billing.accountNumber, "000123");
  await page.goto("/en/settings/properties?id=" + id);
  await expect(field("name")).toHaveValue("AAA Settings House");
  await field("name").fill("ZZZ Settings House");
  await field("billing.waterRate").fill("0.4321");
  await submit("PATCH", api, 200);
  await expect(save).toBeEnabled();
  await expect(field("name")).toHaveValue("ZZZ Settings House");
  await field("billing.trashFee").fill("2.75");
  await form.getByRole("switch", { name: /Wi-?Fi/ }).click();
  await submit("PATCH", api, 200);
  await expect(save).toBeEnabled();
  assert.equal((await page.request.patch(api, { data: first })).status(), 409);
  assert.equal((await staff.request.patch(api, { data: first })).status(), 404);
  await page.reload();
  await expect(field("billing.waterRate")).toHaveValue("0.4321");
  await expect(field("billing.trashFee")).toHaveValue("2.75");
  await expect(field("ownerPhone")).toHaveValue("012345678");
  await expect(form.getByRole("switch", { name: /Wi-?Fi/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  const saved = await db.property.findUniqueOrThrow({ where: { id } });
  assert.equal(saved.name, "ZZZ Settings House");
  assert.equal(saved.trashFee.toString(), "2.75");
  assert.notEqual((await read()).version, first.version);
}

async function walkthrough({ owner: page, staff }, db) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  await page.goto("/en/properties");
  await button("Add property").click();
  const fill = (label, value) =>
    dialog.getByLabel(label, { exact: true }).fill(value);
  await fill("Name", "River House");
  await dialog.getByLabel("Type", { exact: true }).selectOption("house");
  await fill("Floors", "2");
  await fill("Street address", "7, St. 63");
  await fill("District or Khan", "Khan Daun Penh");
  await fill("Province or city", "Phnom Penh");
  await fill("Owner name", "Sok Sophal");
  await fill("Owner phone", "012 345 678");
  await fill("Electricity rate (USD/kWh)", "0.25");
  await fill("Payment due day", "31");
  await dialog.getByLabel("Water billing").selectOption("person");
  await fill("Water rate (USD/person)", "3");
  // A mistake in a closed panel opens it.
  await dialog.getByText("Standard fees and payment terms").click();
  await fill("Trash fee (USD)", "x");
  await dialog.getByText("Standard fees and payment terms").click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.getByText("Enter an amount with up to 2 decimals.").waitFor();
  await expect(dialog.getByLabel("Trash fee (USD)")).toBeFocused();
  await fill("Trash fee (USD)", "1.50");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.waitForURL(/\/en\/properties\/[^/]+$/);
  await page.getByRole("heading", { name: "River House" }).waitFor();
  await page.getByText("No rooms yet").waitFor();
  await page.getByText("0% occupied").waitFor();

  await page.getByText("$3.00/person").waitFor();
  await page.getByText("$1.50", { exact: true }).waitFor();
  await page.getByText("Day 31", { exact: false }).first().waitFor();
  await page.getByLabel("File", { exact: true }).setInputFiles({
    name: "front.png",
    mimeType: "image/png",
    buffer: png,
  });
  await button("Upload file").click();
  await page.getByText("File uploaded.").waitFor();
  await page.getByRole("img", { name: "River House" }).waitFor();

  await button("Add room").first().click();
  await expect(dialog.getByLabel("Property")).toHaveValue("River House");
  await dialog.getByLabel("Room number").fill("201");
  await dialog.getByLabel("Floor").selectOption("2");
  await dialog.getByLabel("Type").selectOption({ label: "Studio" });
  await dialog.getByLabel("Most people allowed").fill("2");
  await dialog.getByLabel("Monthly rate").fill("150.25");
  const save = dialog.getByRole("button", { name: "Save" });
  await save.click();
  await page.getByText("Room added.").waitFor();
  await page.getByRole("link", { name: "201" }).waitFor();
  await expect(page.getByText("$150.25")).toHaveCount(2);

  // The same number again is refused, and the form keeps what was typed.
  await button("Add room").click();
  await dialog.getByLabel("Room number").fill("201");
  await dialog.getByLabel("Type").selectOption({ label: "Studio" });
  await dialog.getByLabel("Most people allowed").fill("2");
  await dialog.getByLabel("Monthly rate").fill("100");
  await save.click();
  await dialog.getByText(/room number is already used/).waitFor();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // Maintenance from the room, then back.
  await page.getByRole("link", { name: "201" }).click();
  await button("Set to maintenance").click();
  await button("End maintenance").waitFor();
  await page.getByRole("link", { name: "Back to property" }).click();
  await page
    .getByRole("row", { name: /201/ })
    .getByText("Maintenance")
    .waitFor();

  // Archive and restore.
  await button("Archive").click();
  await dialog.getByRole("button", { name: "Archive" }).click();
  await button("Restore").waitFor();
  await expect(button("Edit")).toHaveCount(0);
  await expect(button("Add room")).toHaveCount(0);
  const url = page.url();
  await page.goto("/en/properties");
  await page.getByRole("link", { name: "Archived" }).waitFor();
  await expect(page.getByText("River House")).toHaveCount(0);
  await page.goto("/en/properties?archived=1");
  await page.getByText("River House").waitFor();
  await page.goto(url);
  await button("Restore").click();
  await dialog.getByRole("button", { name: "Restore" }).click();
  await button("Archive").waitFor();

  // A rented room blocks archiving, and is named with a link.
  await page.goto("/en/properties/default");
  await button("Archive").click();
  await dialog.getByRole("link", { name: "M1" }).click();
  await page.waitForURL("**/en/rooms/mine");
  await page.getByText("Contract rent").waitFor();
  // The room list on the Rooms page has the new room.
  await page.goto("/en/rooms");
  await page.getByText("201", { exact: true }).waitFor();

  // Edit and delete from the list. A rented room says what to do first.
  await button("Edit room M1").click();
  await expect(dialog.getByLabel("Currency")).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await button("Delete room M1").click();
  await dialog.getByRole("link", { name: "Contract Details" }).waitFor();
  await dialog.getByRole("button", { name: "Close" }).last().click();
  await button("Edit room 201").click();
  await dialog.getByLabel("Monthly rate").fill("155");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByText("Room saved.").waitFor();
  await page.getByRole("row", { name: /201/ }).getByText("$155.00").waitFor();
  await photos(page, staff);
  await button("Delete room 201").click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await page.getByText("Room deleted.").waitFor();
  await expect(button("Edit room 201")).toHaveCount(0);
  await page.reload();
  await button("Edit room M1").waitFor();
  await expect(button("Edit room 201")).toHaveCount(0);
  await staff.goto("/en/rooms");
  await staff.getByRole("link", { name: "M1" }).waitFor();
  await expect(staff.getByRole("button", { name: /Edit room/ })).toHaveCount(0);

  const missing = await page.goto("/en/properties/other");
  await page.getByText("This property was not found.").waitFor();
  assert.ok([200, 404].includes(missing.status()));

  await staff.goto("/en/properties/default");
  await staff.getByRole("link", { name: "M1" }).waitFor();
  await expect(staff.getByText("Full rent roll")).toHaveCount(0);
  for (const name of ["Add room", "Edit", "Archive"])
    await expect(staff.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  assert.equal(
    await db.auditLog.count({ where: { action: "property.archive" } }),
    1,
  );
}

// Uploads a photo larger than the limit, sees it, then removes it.
async function photos(page, staff) {
  const dialog = page.getByRole("dialog");
  const edit = async () => {
    await page.getByRole("button", { name: "Edit room 201" }).click();
    await dialog.getByText("Room photos").click();
  };
  const save = async () => {
    await dialog.getByRole("button", { name: "Save" }).click();
    await dialog.waitFor({ state: "detached" });
  };
  const large = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1200;
    const context = canvas.getContext("2d");
    const noise = context.createImageData(2400, 1200);
    for (let i = 0; i < noise.data.length; i++)
      noise.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
    context.putImageData(noise, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const file = (name, buffer) => ({ name, mimeType: "image/png", buffer });
  const big = Buffer.from(large, "base64");
  await edit();
  await dialog
    .getByLabel("Upload cover photo")
    .setInputFiles(file("a.png", big));
  await dialog
    .getByLabel("Upload photos")
    .setInputFiles([file("b.png", png), file("c.png", png)]);
  await expect(
    dialog.getByRole("button", { name: /Remove photo/ }),
  ).toHaveCount(3);
  await dialog
    .getByLabel("Upload photos")
    .setInputFiles(file("bad.png", Buffer.from("not a picture")));
  await dialog.getByText("could not be read as a photo").waitFor();
  await save();
  const cover = page.getByRole("row", { name: /201/ }).locator("img");
  await expect.poll(() => cover.evaluate((img) => img.naturalWidth)).toBe(1600);
  const src = await cover.getAttribute("src");
  assert.equal((await page.request.get(src)).status(), 200);
  // Staff of another property, and visitors, cannot open it.
  assert.equal((await staff.request.get(src)).status(), 404);
  assert.equal((await fetch(new URL(src, page.url()))).status, 401);
  await edit();
  await dialog.getByRole("button", { name: "Remove photo 1" }).first().click();
  await expect(dialog.getByLabel("Or a cover photo link")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Remove photo/ }),
  ).toHaveCount(2);
  await save();
  await expect(cover).toHaveCount(0);
  assert.equal((await page.request.get(src)).status(), 404);
}

test("property pages and access by role", async (t) => {
  await withTestDatabase(
    async (db, url) => {
      await seed(db);
      let browser, server;
      const storage = await mkdtemp(path.join(tmpdir(), "rhms-app-"));
      try {
        const app = await startApp(url, 3170, { STORAGE_DIR: storage });
        server = app.server;
        browser = await chromium.launch();
        const pages = {};
        for (const role of ["owner", "manager", "staff"]) {
          const page = await browser.newPage({ baseURL: app.origin });
          page.setDefaultTimeout(15000);
          await login(page, role + "@example.test", password);
          await page.waitForURL("**/en/dashboard");
          pages[role] = page;
        }
        await t.test("access", () => access(pages, db));
        await t.test("workbook upsert and access", () =>
          importSettings(pages, db),
        );
        await t.test("walkthrough", () => walkthrough(pages, db));
        await t.test("settings create, repeat edits and stale writes", () =>
          settingsUpdates(pages, db),
        );
      } finally {
        await browser?.close();
        server?.kill();
        await rm(storage, { recursive: true, force: true });
      }
    },
    async () => {},
  );
});
