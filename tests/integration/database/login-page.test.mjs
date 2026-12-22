import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import { register as registerCommonJs } from "tsx/cjs/api";
import { register } from "tsx/esm/api";
import { login, startApp } from "../../setup/app.mjs";
import { withTestDatabase } from "../../setup/database.mjs";
import { objectStore } from "../../setup/object-store.mjs";

// Login page administration and account matching against a throwaway
// PostgreSQL and object store. Every record is synthetic.
register();
registerCommonJs();

const password = "synthetic login password";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const day = 24 * 60 * 60 * 1000;

async function seedUsers(db) {
  const { hashPassword } =
    await import("../../../src/backend/auth/password.ts");
  const account = {
    emailVerified: new Date(),
    passwordHash: await hashPassword(password),
  };
  await db.user.update({
    where: { id: "default-owner" },
    data: { email: "owner@example.test", ...account },
  });
  // An owner of the same organization, but not of this installation.
  const role = await db.role.findUniqueOrThrow({ where: { code: "owner" } });
  await db.user.create({
    data: {
      id: "co-owner",
      email: "co-owner@example.test",
      ...account,
      memberships: { create: { propertyId: "default", roleId: role.id } },
    },
  });
}

async function verifyEditing(t, db, url, store) {
  const { origin, server } = await startApp(url, 3161, store.env);
  const browser = await chromium.launch();
  try {
    const signIn = async (address) => {
      const context = await browser.newContext({ baseURL: origin });
      const page = await context.newPage();
      await login(page, address, password);
      await page.waitForURL("**/en/dashboard");
      return page;
    };
    const owner = await signIn("owner@example.test");
    const coOwner = await signIn("co-owner@example.test");
    const visitor = await browser.newPage({ baseURL: origin });
    const settingsPath = "/api/v1/login-page/settings";
    const upload = (page, data = png) =>
      page.request.post("/api/v1/login-page/images", {
        headers: { "Content-Type": "image/png" },
        data,
      });

    await t.test(
      "only this installation's administrators may edit",
      async () => {
        const { request } = coOwner;
        assert.equal((await request.get(settingsPath)).status(), 403);
        assert.equal(
          (await request.put(settingsPath, { data: {} })).status(),
          403,
        );
        assert.equal((await upload(coOwner)).status(), 403);
        await coOwner.goto("/en/settings");
        await expect(coOwner.getByText("Property settings")).toBeVisible();
        await expect(coOwner.getByText("Login Page Customization")).toHaveCount(
          0,
        );
      },
    );

    await t.test("uploads are checked by content", async () => {
      const svg = await upload(owner, Buffer.from("<svg onload='x()'/>"));
      assert.equal(svg.status(), 415);
      const large = await upload(owner, Buffer.alloc(5 * 1024 * 1024 + 1));
      assert.equal(large.status(), 400);
    });

    await t.test("saving publishes without a restart", async () => {
      await owner.goto("/en/settings/login-page", { waitUntil: "networkidle" });
      await owner
        .getByLabel("Drop a picture here or choose a file")
        .first()
        .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
      await owner.getByLabel("Title (English)").first().fill("Fresh Paint");
      await owner.getByLabel("Primary color").fill("#14532d");
      await owner.getByRole("button", { name: "Save and publish" }).click();
      await expect(owner.getByRole("status").first()).toContainText(
        "Published",
      );

      await visitor.goto("/en/login");
      await expect(
        visitor.getByRole("heading", { name: "Fresh Paint" }),
      ).toBeVisible();
      await expect(visitor.getByRole("button", { name: "Log In" })).toHaveCSS(
        "background-color",
        "rgb(20, 83, 45)",
      );
      const image = visitor.locator("section img").first();
      const src = await image.getAttribute("src");
      assert.ok(src.startsWith(store.env.MINIO_PUBLIC_URL + "/public/login/"));
      const picture = await fetch(src);
      assert.equal(picture.status, 200);
      assert.equal(picture.headers.get("content-type"), "image/png");
      assert.equal(
        await db.auditLog.count({ where: { action: "login-page.update" } }),
        1,
      );
    });

    await t.test("an outdated copy is refused", async () => {
      const { sample, ...current } = await (
        await owner.request.get(settingsPath)
      ).json();
      assert.equal(sample, false);
      const put = (data) => owner.request.put(settingsPath, { data });
      const both = await Promise.all([put(current), put(current)]);
      assert.deepEqual(both.map((r) => r.status()).sort(), [200, 409]);
      const invalid = { ...current, version: 2, autoplaySeconds: 0 };
      assert.equal((await put(invalid)).status(), 400);
    });

    await t.test("unpublished pictures stay private and expire", async () => {
      const { image } = await (await upload(owner)).json();
      const id = image.split("/").pop();
      const draft = `private/platform/drafts/${id}.png`;
      const copy = `public/login/${id}.png`;
      const seen = async (page) => (await page.request.get(image)).status();
      assert.equal(await seen(owner), 200);
      assert.equal(await seen(coOwner), 403);
      assert.equal(await seen(visitor), 401);
      const change = async (edit) => {
        const { sample, ...current } = await (
          await owner.request.get(settingsPath)
        ).json();
        assert.equal(sample, false);
        edit(current);
        return owner.request.put(settingsPath, { data: current });
      };
      const save = async (edit) =>
        assert.equal((await change(edit)).status(), 200);
      const published = async () =>
        (await visitor.request.get("/api/v1/login-page")).json();

      await save((value) => {
        value.slides[1].image = image;
        value.slides[1].enabled = false;
      });
      assert.ok(store.objects.has(draft));
      assert.ok(!store.objects.has(copy));
      assert.equal((await published()).slides.length, 2);

      await save((value) => (value.slides[1].enabled = true));
      assert.ok(store.objects.has(copy));
      const url = (await published()).slides[1].image;
      assert.equal(url, `${store.env.MINIO_PUBLIC_URL}/${copy}`);
      assert.equal((await fetch(url)).status, 200);
      assert.equal((await fetch(url.replace(copy, draft))).status, 403);

      // A refused save must not remove or add copies.
      const stale = await change((value) => {
        value.version -= 1;
        value.slides[1].enabled = false;
      });
      assert.equal(stale.status(), 409);
      assert.ok(store.objects.has(copy));

      await save((value) => value.slides.splice(1, 1));
      assert.equal((await fetch(url)).status, 404);
      const row = () => db.storedFile.findUnique({ where: { id } });
      assert.equal((await row()).status, "ready", "a recent upload is kept");
      const age = (field, days) =>
        db.storedFile.update({
          where: { id },
          data: { [field]: new Date(Date.now() - days * day) },
        });
      await age("createdAt", 2);
      await save(() => {});
      assert.equal((await row()).status, "deleted");
      assert.ok(store.objects.has(draft), "it can still be recovered");
      assert.equal(await seen(owner), 404);
      assert.equal(
        (await change((value) => (value.slides[0].image = image))).status(),
        400,
      );
      await age("deletedAt", 31);
      await save(() => {});
      assert.equal(await row(), null);
      assert.ok(!store.objects.has(draft));
    });

    await t.test("each page shows its own slides", async () => {
      await visitor.goto("/en/register");
      await expect(
        visitor.getByRole("heading", { name: "Fresh Paint" }),
      ).toHaveCount(0);
      await expect(visitor.locator("section img")).toHaveCount(1);
    });

    await t.test("remember me keeps the session for 30 days", async () => {
      const lasting = async (remember) => {
        await db.session.deleteMany({ where: { userId: "default-owner" } });
        const page = await browser.newPage({ baseURL: origin });
        await page.goto("/en/login", { waitUntil: "networkidle" });
        await page.locator("[name=email]").fill("owner@example.test");
        await page.locator("[name=password]").fill(password);
        if (remember) await page.getByLabel("Remember me").check();
        await page.getByRole("button", { name: "Log In" }).click();
        await page.waitForURL("**/en/dashboard");
        const { expires } = await db.session.findFirstOrThrow({
          where: { userId: "default-owner" },
        });
        return (expires - Date.now()) / day;
      };
      assert.ok(Math.abs((await lasting(true)) - 30) < 0.01);
      assert.ok(Math.abs((await lasting(false)) - 1 / 3) < 0.01);
    });
  } finally {
    await browser.close();
    server.kill();
  }
}

async function verifySocial(t, db, url) {
  // Point the app's own database client at the test database, never .env.
  assert.match(url, /^postgresql:\/\/postgres:[^@]+@127\.0\.0\.1:\d+\/fresh$/);
  process.env.DATABASE_URL = url;
  process.env.DEMO_MODE = "false";
  const { matchSocialAccount } =
    await import("../../../src/backend/modules/auth/social.service.ts");
  const { prisma } = await import("../../../src/backend/database/prisma.ts");
  const google = (providerAccountId) => ({
    provider: "google",
    providerAccountId,
    type: "oidc",
  });
  const profile = (email, hd = "example.test") => ({
    email,
    email_verified: true,
    hd,
  });
  try {
    await t.test("Google connects invited accounts only", async () => {
      const match = matchSocialAccount;
      assert.equal(
        await match(google("g0"), profile("new@example.test")),
        null,
      );
      assert.equal(
        await match(google("g1"), profile("co-owner@example.test")),
        "co-owner",
      );
      // Later sign-ins use Google's ID, even after the address changes.
      assert.equal(
        await match(google("g1"), profile("renamed@example.test")),
        "co-owner",
      );
      await db.user.update({
        where: { id: "co-owner" },
        data: { disabledAt: new Date() },
      });
      assert.equal(
        await match(google("g1"), profile("co-owner@example.test")),
        null,
      );
      assert.equal(
        await match(google("g2"), profile("co-owner@example.test")),
        null,
      );
      assert.equal(await db.account.count(), 1);
      assert.equal(
        await db.user.count({ where: { email: "new@example.test" } }),
        0,
      );
    });
  } finally {
    await prisma.$disconnect();
  }
}

test("login page settings and sign-in", { timeout: 300_000 }, async (t) => {
  const store = await objectStore();
  try {
    await withTestDatabase(
      async (db, url) => {
        await seedUsers(db);
        await verifyEditing(t, db, url, store);
        await verifySocial(t, db, url);
      },
      async () => {},
    );
  } finally {
    store.server.close();
  }
});
