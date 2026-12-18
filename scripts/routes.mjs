import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.APP_URL || "http://localhost:3000";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ baseURL: origin });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/en");
  await page.getByText(/Demo ·/).waitFor();
  assert.equal(new URL(page.url()).pathname, "/en/dashboard");
  const api = page.request;
  const tenants = await api.get("/api/v1/tenants");
  assert.equal(tenants.status(), 200);
  assert.equal((await tenants.json()).length, 5);
  assert.equal(
    (await (await api.get("/api/v1/tenants/1")).json()).tenant,
    "Sok Dara",
  );
  assert.equal((await api.get("/api/v1/tenants/3")).status(), 404);
  assert.equal((await api.get("/api/v1/rooms")).status(), 200);
  for (const [method, path] of [
    ["post", "tenants"],
    ["patch", "tenants/1"],
    ["delete", "tenants/1"],
    ["post", "rooms"],
  ]) {
    assert.equal(
      (await api[method]("/api/v1/" + path, { data: {} })).status(),
      403,
    );
  }
  console.log("Tenant API reads and demo write protection passed");
  const link = (name) =>
    page.getByRole("link", { name, exact: true }).first().click();
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await link("Tenants");
  await link("Add tenant");
  await page.locator('[name="tenant"]').fill("Route Test");
  await button("Save");
  await page.waitForURL("**/en/tenants/3");
  await page.getByText("Route Test").waitFor();
  await link("Edit tenant");
  await page.locator('[name="tenant"]').fill("Edited Test");
  await button("Save");
  await page.getByText("Edited Test").waitFor();
  await button("Remove tenant");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove tenant" })
    .click();
  await page.waitForURL("**/en/tenants");
  await page.getByText("Sok Dara").waitFor();
  console.log("Routed tenant create, edit and removal passed");
  await page.goto("/km/tenants/1");
  await page.locator('html[lang="km"]').waitFor();
  await page.getByText("Sok Dara").waitFor();
  await button("English");
  await page.waitForURL("**/en/tenants/1");
  await page.locator('html[lang="en"]').waitFor();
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
    "settings",
  ]) {
    const response = await api.get("/km/" + path);
    assert.equal(response.status(), 200, path);
    if (path.startsWith("portal"))
      assert.ok(!(await response.text()).includes("Sok Dara"));
  }
  await page.goto("/fr/dashboard");
  await page.getByText(/404 ·/).waitFor();
  assert.deepEqual(errors, []);
  console.log("Locale navigation, auth, portal and not-found pages passed");
} finally {
  await browser.close();
}
