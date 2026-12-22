import assert from "node:assert/strict";
import { chromium } from "playwright/test";
import { hashPassword } from "../../src/backend/auth/password.ts";
import { login, startApp } from "./app.mjs";

// G03 acceptance over HTTP: Manager A of the default property cannot read,
// change or export a tenant from property B. Synthetic records only.
async function seedProperties(db) {
  const role = (code) => db.role.findUniqueOrThrow({ where: { code } });
  const tenantRoom = (id, floorId, name) =>
    db.room.create({
      data: {
        id,
        unit: id,
        rent: 100,
        floorId,
        contracts: {
          create: {
            status: "active",
            startDate: new Date("2026-12-01T00:00:00Z"),
            rent: 100,
            tenants: {
              create: { isPrimary: true, tenant: { create: { name } } },
            },
          },
        },
      },
    });
  await db.user.create({ data: { id: "owner-b", name: "Owner B" } });
  // Owner B runs a separate business, so a separate organization.
  await db.organization.create({
    data: {
      id: "org-owner-b",
      name: "Owner B",
      members: { create: { userId: "owner-b", role: "owner" } },
    },
  });
  await db.property.create({
    data: {
      id: "property-b",
      name: "Property B",
      ownerId: "owner-b",
      organizationId: "org-owner-b",
      floors: { create: { id: "floor-b", number: 1 } },
      memberships: {
        create: { userId: "owner-b", roleId: (await role("owner")).id },
      },
    },
  });
  await tenantRoom("room-a", "default-floor", "Dara A");
  await tenantRoom("room-b", "floor-b", "Vanna B");
  await db.user.create({
    data: {
      id: "manager-a",
      email: "manager-a@example.test",
      emailVerified: new Date(),
      passwordHash: await hashPassword("synthetic manager password"),
      memberships: {
        create: { propertyId: "default", roleId: (await role("manager")).id },
      },
    },
  });
}

export async function verifyAuthorization(db, url) {
  await seedProperties(db);
  let browser, server;
  try {
    const app = await startApp(url, 3150);
    server = app.server;
    browser = await chromium.launch();
    const page = await browser.newPage({ baseURL: app.origin });
    await login(page, "manager-a@example.test", "synthetic manager password");
    await page.waitForURL("**/en/dashboard");
    const { request } = page;
    const status = async (response) => (await response).status();

    const list = await (await request.get("/api/v1/tenants")).json();
    assert.deepEqual(
      list.map((row) => row.id),
      ["room-a"],
    );
    assert.equal(await status(request.get("/api/v1/tenants/room-a")), 200);
    assert.equal(await status(request.get("/api/v1/tenants/room-b")), 404);
    const change = { previous: "Vanna B", tenant: "Changed" };
    assert.equal(
      await status(request.patch("/api/v1/tenants/room-b", { data: change })),
      404,
    );
    assert.equal(
      await status(
        request.delete("/api/v1/tenants/room-b", {
          data: { previous: "Vanna B" },
        }),
      ),
      404,
    );
    assert.equal(
      await status(
        request.post("/api/v1/invoices", { data: { id: "room-b" } }),
      ),
      404,
    );
    const rooms = await (await request.get("/api/v1/rooms")).json();
    assert.ok(rooms.every((row) => row.id !== "room-b"));
    assert.equal(await db.tenant.count({ where: { name: "Vanna B" } }), 1);
    console.log(
      "G03 passed: Manager A was denied read, change and export of a property B tenant",
    );
  } finally {
    await browser?.close();
    server?.kill();
    await db.session.deleteMany({ where: { userId: "manager-a" } });
  }
}
