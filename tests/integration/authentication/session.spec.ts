import { test, expect } from "playwright/test";

test("signed-out owner routes redirect to the localized login", async ({
  request,
}) => {
  for (const locale of ["en", "km"]) {
    for (const path of [
      "dashboard",
      "rooms",
      "rooms/1",
      "properties",
      "properties/1",
      "tenants/1",
      "invoices",
    ]) {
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
    ["GET", "rooms/1"],
    ["PATCH", "rooms/1/maintenance"],
    ["GET", "properties"],
    ["POST", "properties"],
    ["GET", "properties/1"],
    ["PATCH", "properties/1"],
    ["POST", "properties/1/archive"],
    ["POST", "properties/1/restore"],
    ["GET", "tenants"],
    ["GET", "tenants/1"],
    ["POST", "rooms"],
    ["POST", "tenants"],
    ["PATCH", "tenants/1"],
    ["DELETE", "tenants/1"],
    ["PATCH", "tenants/1/profile"],
    ["GET", "tenants/photos/1"],
    ["POST", "invoices"],
    ["GET", "invoices/1/pdf"],
    ["GET", "billing/summary"],
    ["GET", "billing/contracts?period=2026-11"],
    ["POST", "billing/preview"],
    ["POST", "billing/generate"],
    ["GET", "billing/history"],
    ["POST", "billing/overdue/preview"],
    ["POST", "billing/overdue/apply"],
    ["GET", "billing/automation"],
    ["PATCH", "billing/automation"],
    ["GET", "tenants/1/ledger"],
    ["GET", "tenants/1/ledger/summary"],
    ["GET", "tenants/1/ledger/entry-1"],
    ["GET", "tenants/1/ledger/export/csv"],
    ["GET", "tenants/1/ledger/export/pdf"],
    ["POST", "payments"],
    ["GET", "contracts"],
    ["GET", "contracts/1"],
    ["PATCH", "contracts/1"],
    ["PATCH", "contracts/1/capacity"],
    ["POST", "contracts/1/renew"],
    ["POST", "contracts/1/occupants"],
    ["PATCH", "contracts/1/occupants/1"],
    ["POST", "contracts/1/occupants/1/move-out"],
    ["POST", "contracts/1/occupants/1/reveal-id"],
    ["GET", "contracts/1/invoices?period=2026-12"],
    ["POST", "contracts/1/invoices"],
    ["POST", "contracts/1/deposit"],
    ["POST", "contracts/1/checkout"],
    ["POST", "contracts/1/checkout/preview"],
    ["POST", "contracts/1/documents"],
    ["GET", "contracts/1/documents/1"],
    ["GET", "contracts/1/agreement"],
    ["POST", "contracts/1/email"],
    ["GET", "contracts/terms"],
    ["PATCH", "contracts/terms"],
  ]) {
    const response = await request.fetch("/api/v1/" + path, { method });
    expect(response.status(), path).toBe(401);
    expect(await response.json()).toEqual({ error: "UNAUTHENTICATED" });
  }
});
