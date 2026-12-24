import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { chromium, expect } from "playwright/test";
import { hashPassword } from "../../src/backend/auth/password.ts";
import { login, startApp } from "./app.mjs";

export async function verifyAuthentication(db, url) {
  const email = "owner@example.test",
    password = "synthetic test password",
    next = "new synthetic test password";
  const credentials = {
    emailVerified: new Date(),
    passwordHash: await hashPassword(password),
  };
  await db.user.update({
    where: { id: "default-owner" },
    data: { email, ...credentials },
  });
  await db.user.create({
    data: {
      id: "admin",
      email: "admin@example.test",
      ...credentials,
      roles: {
        create: {
          role: { create: { code: "super_admin", name: "Administrator" } },
        },
      },
    },
  });
  const key = randomBytes(32).toString("hex");
  let token;
  const inbox = createServer(async (req, res) => {
    if (req.headers.authorization !== "Bearer " + key)
      return res.writeHead(403).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    const mail = JSON.parse(body);
    if (mail.email === email) token = mail.token;
    res.writeHead(204).end();
  });
  inbox.listen(0, "127.0.0.1");
  await once(inbox, "listening");
  let browser, server;
  try {
    const app = await startApp(url, 3149, {
      RECOVERY_DELIVERY_SECRET: key,
      RECOVERY_DELIVERY_URL: "http://127.0.0.1:" + inbox.address().port,
    });
    const { origin } = app;
    server = app.server;
    browser = await chromium.launch();
    const page = await browser.newPage({ baseURL: origin });
    const admin = await browser.newPage({
      baseURL: origin,
      viewport: { width: 375, height: 812 },
    });
    const session = async (p) =>
      (await p.request.get("/api/auth/session")).json();
    await login(page, email, password);
    await page.waitForURL("**/en/dashboard");
    assert.equal((await session(page)).user.id, "default-owner");
    const disable = (p, id) =>
      p.request.post("/api/v1/users/" + id + "/disable", {
        headers: { origin },
      });
    assert.equal((await disable(page, "admin")).status(), 403);
    await admin.goto("/km/forgot-password", { waitUntil: "networkidle" });
    await admin.locator("[name=email]").fill(email);
    await admin.locator("form button").click();
    await expect.poll(() => !!token).toBe(true);
    await admin.goto("/km/reset-password#token=" + token, {
      waitUntil: "networkidle",
    });
    await admin.locator("[name=password]").fill(next);
    await admin.locator("form button[type=submit]").click();
    await expect(admin.locator("[role=status]")).toContainText("បានប្ដូរ");
    const replay = await admin.request.post("/api/v1/auth/reset-password", {
      headers: { origin },
      data: { token, password },
    });
    assert.equal(replay.status(), 400);
    assert.equal(await session(page), null);
    await login(page, email, next);
    await page.waitForURL("**/en/dashboard");
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/en/login");
    assert.equal(await session(page), null);
    assert.equal(await db.session.count(), 0);
    await login(page, email, next);
    await page.waitForURL("**/en/dashboard");
    await login(admin, "admin@example.test", password, "km");
    // Both database suites run in parallel, so allow for a slow first sign-in.
    await expect
      .poll(async () => (await session(admin))?.user.id, { timeout: 20_000 })
      .toBe("admin");
    assert.equal((await disable(admin, "default-owner")).status(), 204);
    assert.equal((await disable(admin, "default-owner")).status(), 204);
    assert.equal(
      await db.auditLog.count({ where: { action: "account.disable" } }),
      1,
    );
    assert.equal((await page.request.get("/api/v1/rooms")).status(), 401);
    assert.equal(await session(page), null);
    await login(page, email, next);
    await expect(page.getByRole("status")).toContainText("Sign-in failed");
    console.log(
      "G02 passed: bilingual login, sign-out, reset replay, disable denial, retry and revocation",
    );
  } finally {
    await browser?.close();
    server?.kill();
    inbox.close();
  }
}
