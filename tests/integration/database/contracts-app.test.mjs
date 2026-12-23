import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import { login, startApp } from "../../setup/app.mjs";
import { mailServer } from "../../setup/mail.mjs";
import { withTestDatabase } from "../../setup/database.mjs";
import { hashPassword } from "../../../src/backend/auth/password.ts";

// The built app over HTTP and in a browser: who may do what, private files,
// the emailed agreement, and a whole checkout. Needs `pnpm build` first.
const password = "synthetic contract password";
const day = (value) => new Date(value + "T00:00:00Z");
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Phnom_Penh",
}).format(new Date());
const shift = (days) =>
  new Date(Date.parse(today) + days * 864e5).toISOString().slice(0, 10);

let keys = 0;
const key = () => `00000000-0000-4000-9000-${String(++keys).padStart(12, "0")}`;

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
  // The business belongs to the owner who signs in.
  for (const [userId, role] of [
    ["default-owner", "admin"],
    ["app-owner", "owner"],
  ])
    await db.organizationMember.update({
      where: {
        organizationId_userId: { organizationId: "org-default-owner", userId },
      },
      data: { role },
    });
  await db.property.create({
    data: {
      id: "other",
      name: "Other",
      ownerId: "default-owner",
      organizationId: "org-default-owner",
      floors: { create: { id: "other-floor", number: 1 } },
    },
  });
  const contract = (id, floorId) =>
    db.contract.create({
      data: {
        id,
        status: "active",
        startDate: day(shift(-20)),
        endDate: day(shift(345)),
        rent: 300,
        room: { create: { id: id + "-room", unit: id, rent: 300, floorId } },
        tenants: {
          create: {
            isPrimary: true,
            tenant: {
              create: {
                id: id + "-tenant",
                name: "Sok " + id,
                email: `${id}@example.test`,
              },
            },
          },
        },
      },
    });
  await contract("mine", "default-floor");
  await contract("theirs", "other-floor");
  await db.contractOccupant.updateMany({ data: { idNumber: "012345678" } });
}

async function access(browser, origin, db, mail) {
  const signIn = async (role) => {
    const page = await browser.newPage({ baseURL: origin });
    await login(page, role + "@example.test", password);
    await page.waitForURL("**/en/dashboard");
    return page;
  };
  const [owner, manager, staff] = [
    await signIn("owner"),
    await signIn("manager"),
    await signIn("staff"),
  ];
  const api = "/api/v1/contracts/";
  const status = async (response) => (await response).status();
  const upload = (page, id, buffer, requestKey = key()) =>
    page.request.post(`${api}${id}/documents`, {
      multipart: {
        requestKey,
        file: { name: "ហត្ថលេខា.pdf", mimeType: "application/pdf", buffer },
      },
    });
  const pdf = Buffer.from("%PDF-1.7 signed copy");

  const read = await manager.request.get(api + "mine");
  assert.equal(read.status(), 200);
  assert.ok(!(await read.text()).includes("012345678"));
  assert.equal(await status(manager.request.get(api + "theirs")), 404);
  const list = await (await manager.request.get("/api/v1/contracts")).json();
  assert.deepEqual(
    list.rows.map((row) => row.id),
    ["mine"],
  );

  // Files: real type, size, private address, and nobody else's.
  assert.equal(
    await status(upload(manager, "mine", Buffer.from("<html>"))),
    400,
  );
  const large = Buffer.alloc(10 * 1024 * 1024 + 1);
  pdf.copy(large);
  assert.equal(await status(upload(manager, "mine", large)), 400);
  assert.equal(await status(upload(manager, "theirs", pdf)), 404);
  assert.equal(await status(upload(staff, "mine", pdf)), 403);
  const requestKey = key();
  assert.equal(await status(upload(manager, "mine", pdf, requestKey)), 201);
  assert.equal(await status(upload(manager, "mine", pdf, requestKey)), 200);
  assert.equal(await db.contractDocument.count(), 1);
  const file = `${api}mine/documents/${requestKey}`;
  const saved = await owner.request.get(file);
  assert.deepEqual(await saved.body(), pdf);
  assert.equal(saved.headers()["x-content-type-options"], "nosniff");
  assert.match(saved.headers()["cache-control"], /no-store/);
  assert.match(saved.headers()["content-disposition"], /^inline;/);
  assert.equal(await status(staff.request.get(file)), 403);
  assert.equal((await fetch(origin + file)).status, 401);
  assert.equal(
    await status(owner.request.get(`${api}theirs/documents/${requestKey}`)),
    404,
  );

  // Staff see no contract; only the owner sees a whole ID number.
  assert.equal(await status(staff.request.get(api + "mine")), 403);
  assert.equal(await status(staff.request.get("/api/v1/contracts")), 403);
  assert.equal(
    await status(
      staff.request.post(api + "mine/deposit", {
        data: {
          mode: "refund",
          applied: "0",
          refunded: "0",
          forfeited: "0",
          method: "cash",
          reference: "",
          date: today,
          reason: "",
          expected: { applied: "0", refunded: "0", forfeited: "0" },
          requestKey: key(),
        },
      }),
    ),
    403,
  );
  await staff.goto("/en/contracts/mine");
  await expect(
    staff.getByText("You do not have permission to view contracts."),
  ).toBeVisible();
  const occupant = await db.contractOccupant.findFirstOrThrow({
    where: { contractId: "mine" },
  });
  const reveal = `${api}mine/occupants/${occupant.id}/reveal-id`;
  assert.equal(await status(manager.request.post(reveal, { data: {} })), 403);
  assert.deepEqual(
    await (await owner.request.post(reveal, { data: {} })).json(),
    { idNumber: "012345678" },
  );
  const terms = { data: { en: "Terms", km: "លក្ខខណ្ឌ" } };
  assert.equal(await status(manager.request.patch(api + "terms", terms)), 403);

  // Only the owner sees or changes the numbering, and it never goes back.
  const numbering = "/api/v1/document-numbers";
  for (const page of [manager, staff])
    assert.equal(await status(page.request.get(numbering)), 403);
  assert.equal((await fetch(origin + numbering)).status, 401);
  const { numbers } = await (await owner.request.get(numbering)).json();
  const renumber = (page, prefix, next) =>
    status(
      page.request.put(numbering, {
        data: {
          numbers: numbers.map((row) =>
            row.kind === "receipt"
              ? { ...row, prefix, next }
              : { ...row, next: null },
          ),
        },
      }),
    );
  assert.equal(await renumber(manager, "R", 100), 403);
  assert.equal(await renumber(owner, "r-", 100), 400);
  assert.equal(await renumber(owner, "PAY", 100), 400);
  assert.equal(await renumber(owner, "R", 100), 200);
  assert.equal(await renumber(owner, "R", 99), 409);
  await owner.goto("/en/settings/numbering", { waitUntil: "networkidle" });
  const receipts = owner.getByRole("row", { name: /^Receipts/ });
  await receipts.getByLabel("Next number").fill("250");
  await owner.getByRole("button", { name: "Save", exact: true }).click();
  await expect(owner.getByText("Numbering saved.")).toBeVisible();
  await expect(receipts.getByRole("status")).toHaveText(/^R-\d{4}-000250$/);

  // Tenant details: staff edit the person but not the identity.
  const saved0 = await db.tenant.findUniqueOrThrow({
    where: { id: "mine-tenant" },
  });
  const profile = {
    name: "Sok mine",
    phone: "012 345 678",
    email: "mine@example.test",
    gender: "",
    birthDate: "",
    emergency: { name: "", relationship: "", phone: "" },
    idNumber: "",
    removePhoto: false,
    version: saved0.updatedAt.toISOString(),
  };
  const editTenant = (page, room, change = {}) =>
    status(
      page.request.patch(`/api/v1/tenants/${room}/profile`, {
        data: { ...profile, ...change },
      }),
    );
  assert.equal(await editTenant(staff, "mine-room", { idNumber: "1" }), 403);
  assert.equal(await editTenant(staff, "theirs-room"), 404);
  assert.equal(await editTenant(staff, "mine-room", { phone: "x" }), 400);
  assert.equal(await editTenant(staff, "mine-room"), 204);
  assert.equal(await editTenant(manager, "mine-room"), 409);
  await staff.goto("/en/tenants/mine-room/edit");
  await expect(staff.getByLabel("Phone number")).toHaveValue("012 345 678");
  await expect(staff.getByLabel("ID number")).toHaveCount(0);

  await manager.goto("/en/tenants/mine-room/edit", {
    waitUntil: "networkidle",
  });
  await expect(manager.getByText(/•••••5678/)).toBeVisible();
  await manager.getByLabel("Full name").fill("Sok Mina");
  await manager.getByLabel("Date of birth").fill("1996-04-12");
  await manager.getByLabel("Gender").selectOption("female");
  const photo = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  await manager
    .getByLabel("Upload photo")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: photo });
  await manager.getByRole("button", { name: "Save" }).click();
  await manager.waitForURL("**/en/tenants/mine-room");
  await expect(manager.getByText("Sok Mina")).toBeVisible();
  await expect(manager.getByText("012 345 678")).toBeVisible();
  const person = await db.contractOccupant.findFirstOrThrow({
    where: { contractId: "mine" },
    include: { tenant: true },
  });
  assert.equal(person.tenant.name, "Sok Mina");
  assert.equal(
    person.tenant.birthDate.toISOString().slice(0, 10),
    "1996-04-12",
  );
  assert.equal(person.tenant.gender, "female");
  const photoPath = "/api/v1/tenants/photos/mine-tenant";
  const picture = await staff.request.get(photoPath);
  assert.equal(picture.headers()["content-type"], "image/png");
  assert.deepEqual(await picture.body(), photo);
  assert.equal(
    await status(staff.request.get("/api/v1/tenants/photos/theirs-tenant")),
    404,
  );

  // Someone without a room is created, listed and then opened to get one.
  await staff.goto("/en/tenants/create", { waitUntil: "networkidle" });
  await staff.getByLabel("Full name").fill("Later Person");
  await staff.getByLabel("Phone number").fill("011 222 333");
  await staff.getByRole("button", { name: "Review tenant" }).click();
  await staff.getByRole("button", { name: "Create tenant" }).click();
  await staff.waitForURL("**/en/tenants");
  await staff.getByRole("link", { name: /Later Person/ }).click();
  await staff.waitForURL("**/en/tenants/create?tenant=*");
  await expect(staff.getByLabel("Phone number")).toHaveValue("011 222 333");
  assert.equal(person.idNumber, "012345678");

  // Print, PDF and email use the same agreement.
  const print = await manager.request.get("/km/contracts/mine/agreement/print");
  assert.equal(print.status(), 200);
  assert.match(await print.text(), /កិច្ចសន្យាជួលបន្ទប់/);
  assert.equal(
    await status(manager.request.get("/en/contracts/theirs/agreement/print")),
    404,
  );
  const document = await manager.request.get(
    api + "mine/agreement?language=km",
  );
  assert.equal((await document.body()).subarray(0, 5).toString(), "%PDF-");
  const sendKey = key();
  const send = (requestKey) =>
    manager.request.post(api + "mine/email", {
      data: { recipient: "mine@example.test", language: "en", requestKey },
    });
  assert.equal((await (await send(sendKey)).json()).status, "sent");
  assert.equal(await status(send(sendKey)), 200);
  assert.equal(mail.messages.length, 1);
  assert.match(mail.messages[0], /To: mine@example\.test/);
  assert.match(mail.messages[0], /application\/pdf/);
  await Promise.all([manager.close(), staff.close()]);
  return owner;
}

// Occupant, invoice, deposit and checkout, clicked by the owner.
async function walkthrough(page, db) {
  await db.deposit.create({
    data: {
      contractId: "mine",
      amount: 100,
      currency: "USD",
      receivedAt: day(shift(-20)),
    },
  });
  const dialog = page.getByRole("dialog");
  await page.goto("/en/contracts", { waitUntil: "networkidle" });
  await page
    .getByRole("link", { name: /^RC-\d{4}-\d{4}$/ })
    .first()
    .click();
  await page.waitForURL("**/en/contracts/mine");
  await page.waitForLoadState("networkidle");
  const notice = page.getByText("Saved.", { exact: true });

  await page.getByRole("button", { name: "Set limit" }).click();
  await dialog.getByLabel("Most people allowed").fill("2");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/^1 of 2 allowed/)).toBeVisible();
  await page.getByRole("button", { name: "Add Occupant" }).click();
  await dialog.getByLabel("Name").fill("Sok Lina");
  await dialog.getByLabel("Relationship").fill("Sister");
  await dialog.getByLabel("ID no.").fill("999988887777");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/^2 of 2 allowed/)).toBeVisible();
  await expect(page.getByText("••••••••7777")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add Occupant" }),
  ).toBeDisabled();

  await page.getByRole("button", { name: "Edit Details" }).click();
  await dialog.getByLabel("Internet fee (USD)").fill("5");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(notice).toBeVisible();
  await expect(page.getByText("$5.00", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Checkout" }).click();
  await page.waitForURL("**/checkout");
  await page.waitForLoadState("networkidle");
  const next = page.getByRole("button", { name: "Next" });
  await next.click();
  await expect(page.getByText("no metered electricity")).toBeVisible();
  await next.click();
  await page.getByRole("button", { name: "Add damage charge" }).click();
  await page.getByLabel("What was damaged or missing").fill("Broken door");
  await page.getByLabel("Amount (USD)").fill("25");
  await next.click();
  await expect(page.getByText("Broken door")).toBeVisible();
  await expect(page.getByText("Rent for the days stayed")).toBeVisible();
  await next.click();
  await expect(page.getByLabel("Settlement")).toHaveValue("apply");
  await next.click();
  const confirm = page.getByRole("button", { name: "Confirm checkout" });
  await expect(confirm).toBeEnabled();
  assert.equal(await db.invoice.count(), 0);
  await confirm.dblclick();
  await expect(notice).toBeVisible();

  const contract = await db.contract.findUniqueOrThrow({
    where: { id: "mine" },
    include: { invoices: true, occupants: true },
  });
  assert.equal(contract.status, "terminated");
  assert.equal(contract.invoices.length, 1);
  assert.equal(contract.invoices[0].kind, "final");
  assert.ok(contract.occupants.every((row) => row.movedOutOn));
  await page.getByRole("link", { name: /^Contract / }).click();
  await expect(page.getByText("Ended", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Checkout" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Renew" })).toHaveCount(0);
  await page.goto("/en/contracts/mine/checkout");
  await page.waitForURL("**/en/contracts/mine");
}

test("contract pages over HTTP: access, files, email and checkout", async () => {
  const folder = mkdtempSync(path.join(tmpdir(), "rhms-app-files-"));
  const mail = await mailServer();
  let browser, server;
  try {
    await withTestDatabase(
      async (db, url) => {
        await seed(db);
        const app = await startApp(url, 3151, {
          STORAGE_DIR: folder,
          SMTP_HOST: "127.0.0.1",
          SMTP_PORT: String(mail.port),
          SMTP_USER: "",
          SMTP_FROM: "Rental <rental@example.test>",
        });
        server = app.server;
        browser = await chromium.launch();
        const owner = await access(browser, app.origin, db, mail);
        await walkthrough(owner, db);
        await browser.close();
        server.kill();
        server = undefined;
      },
      async () => {},
    );
  } finally {
    await browser?.close();
    server?.kill();
    mail.server.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
