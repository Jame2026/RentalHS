import { test, expect } from "playwright/test";

test("signed-out owner routes redirect to the localized login", async ({
  request,
}) => {
  for (const locale of ["en", "km"]) {
    for (const path of ["dashboard", "rooms", "tenants/1", "invoices"]) {
      const response = await request.get(`/${locale}/${path}`, {
        maxRedirects: 0,
      });
      expect(response.status()).toBe(307);
      expect(
        new URL(response.headers().location, response.url()).pathname,
      ).toBe(`/${locale}/login`);
    }
  }
});
test("signed-out API callers cannot read or change owner data", async ({
  request,
}) => {
  const session = await request.get("/api/auth/session");
  expect(await session.json()).toBeNull();
  for (const [method, path] of [
    ["GET", "rooms"],
    ["GET", "tenants"],
    ["GET", "tenants/1"],
    ["POST", "rooms"],
    ["POST", "tenants"],
    ["PATCH", "tenants/1"],
    ["DELETE", "tenants/1"],
    ["POST", "invoices"],
  ]) {
    const response = await request.fetch("/api/v1/" + path, { method });
    expect(response.status(), path).toBe(401);
    expect(await response.json()).toEqual({ error: "UNAUTHENTICATED" });
  }
});
