import { test, expect } from "playwright/test";

test("demo lists rooms and occupied units separately", async ({ request }) => {
  const tenants = await request.get("/api/v1/tenants");
  expect(tenants.status()).toBe(200);
  expect(await tenants.json()).toHaveLength(6);
  const room = await request.get("/api/v1/tenants/1");
  expect(await room.json()).toMatchObject({ tenant: "Sok Dara" });
  expect((await request.get("/api/v1/tenants/3")).status()).toBe(404);
  const rooms = await request.get("/api/v1/rooms");
  expect(rooms.status()).toBe(200);
  expect(await rooms.json()).toHaveLength(9);
});
test("demo blocks writes on current and legacy URLs", async ({ request }) => {
  for (const [method, path] of [
    ["POST", "rentals"],
    ["PATCH", "rentals/1"],
    ["POST", "v1/tenants"],
    ["PATCH", "v1/tenants/1"],
    ["DELETE", "v1/tenants/1"],
    ["POST", "v1/rooms"],
  ]) {
    expect(
      (await request.fetch("/api/" + path, { method, data: {} })).status(),
      path,
    ).toBe(403);
  }
});
test("invoice endpoints reject invalid JSON payloads and unsupported media", async ({
  request,
}) => {
  for (const path of ["/api/invoice", "/api/v1/invoices"]) {
    expect((await request.post(path, { data: {} })).status()).toBe(400);
    expect((await request.post(path, { data: "text" })).status()).toBe(415);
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
