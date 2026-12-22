import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "playwright/test";
import { propertyInput } from "../../fixtures/property.ts";
import { login, startApp } from "../../setup/app.mjs";
import { withTestDatabase } from "../../setup/database.mjs";
import { mailServer } from "../../setup/mail.mjs";

// The built app with a fake mail server: a visitor signs up, starts as a
// renter and later becomes a property owner. Every record is synthetic.
const email = "visitor@example.test";
const password = "synthetic visitor password";

// The one-time link in a message, whichever encoding the mailer chose.
function linkIn(message) {
  const [head, ...rest] = message.split("\n\n");
  const body = rest.join("\n\n");
  const text = /base64/i.test(head)
    ? Buffer.from(body, "base64").toString()
    : body.replace(/=\n/g, "").replace(/=3D/g, "=");
  return new URL(text.match(/http\S+#token=[\w-]{43}/)[0]);
}

async function verify(t, db, url, mail) {
  const { origin, server } = await startApp(url, 3162, {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(mail.port),
    SMTP_USER: "",
    SMTP_FROM: "Rental <rental@example.test>",
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: origin });
    const register = (data, from = origin) =>
      page.request.post("/api/v1/auth/register", {
        headers: { origin: from },
        data,
      });
    const own = (name) =>
      page.request.post("/api/v1/organizations", { data: { name } });
    const received = (count) =>
      expect.poll(() => mail.messages.length).toBe(count);
    let link;

    await t.test("the form checks its fields and emails a link", async () => {
      await page.goto("/en/login");
      await page.getByRole("link", { name: "Sign Up" }).click();
      await page.waitForURL("**/en/register");
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Sign Up" }).click();
      await expect(page.getByText("Enter your name.")).toBeVisible();
      await page.getByLabel("Full name").fill("Test Visitor");
      await page.getByLabel("Email address").fill(email.toUpperCase());
      await page.getByRole("button", { name: "Sign Up" }).click();
      await expect(page.getByRole("status")).toContainText("Check your email");
      await received(1);
      link = linkIn(mail.messages[0]);
      assert.equal(link.pathname, "/en/invite");
      const user = await db.user.findUniqueOrThrow({
        where: { email },
        include: { roles: true, memberships: true, organizations: true },
      });
      assert.equal(user.passwordHash, null);
      assert.equal(user.emailVerified, null);
      assert.equal(
        user.roles.length + user.memberships.length + user.organizations.length,
        0,
      );
    });

    await t.test("extra fields and other sites are refused", async () => {
      const input = { name: "Test", email: "x@example.test" };
      assert.equal(
        (await register({ ...input, role: "super_admin" })).status(),
        400,
      );
      assert.equal((await register(input, "https://x.test")).status(), 403);
    });

    await t.test("signing up again replaces the unused link", async () => {
      assert.equal((await register({ name: "Other", email })).status(), 202);
      await received(2);
      const old = link;
      link = linkIn(mail.messages[1]);
      assert.notEqual(link.hash, old.hash);
      const reused = await page.request.post("/api/v1/auth/accept-invitation", {
        headers: { origin },
        data: { token: old.hash.slice("#token=".length), password },
      });
      assert.equal(reused.status(), 400);
      const user = await db.user.findUniqueOrThrow({ where: { email } });
      assert.equal(user.name, "Test Visitor");
    });

    await t.test("a renter reaches only the personal home page", async () => {
      await page.goto(link.pathname + link.hash, { waitUntil: "networkidle" });
      await page.locator("[name=password]").fill(password);
      await page.getByRole("button", { name: "Set password" }).click();
      await expect(page.getByRole("status")).toContainText("password is set");
      await login(page, email, password);
      await page.waitForURL("**/en/portal/dashboard");
      await expect(
        page.getByRole("heading", { name: "Welcome, Test Visitor" }),
      ).toBeVisible();
      assert.deepEqual(
        await (await page.request.get("/api/v1/rentals")).json(),
        [],
      );
      const create = await page.request.post("/api/v1/properties", {
        data: propertyInput(),
      });
      assert.equal(create.status(), 403);
      assert.equal((await page.request.get("/api/v1/users")).status(), 403);
    });

    await t.test(
      "an address in use gets the same answer, no email",
      async () => {
        const before = await db.user.findUniqueOrThrow({ where: { email } });
        assert.equal((await register({ name: "Thief", email })).status(), 202);
        // A later sign-up arrives, so the earlier one is finished too.
        const later = { name: "Later", email: "later@example.test" };
        assert.equal((await register(later)).status(), 202);
        await received(3);
        assert.match(mail.messages[2], /later@example\.test/);
        const after = await db.user.findUniqueOrThrow({ where: { email } });
        assert.equal(after.passwordHash, before.passwordHash);
        assert.equal(after.name, "Test Visitor");
      },
    );

    await t.test(
      "the renter becomes an owner of a separate business",
      async () => {
        await page.getByLabel("Business name").fill("Visitor Homes");
        await page
          .getByRole("button", { name: "Become a property owner" })
          .click();
        await page.waitForURL("**/en/properties");
        assert.equal((await own("Second")).status(), 409);
        assert.equal(await db.organization.count(), 2);
        const create = await page.request.post("/api/v1/properties", {
          data: propertyInput({ name: "Visitor House" }),
        });
        assert.equal(create.status(), 201);
        const { id } = await create.json();
        const property = await db.property.findUniqueOrThrow({
          where: { id },
          include: { organization: true },
        });
        assert.equal(property.organization.name, "Visitor Homes");
        // Nothing of the other business is in reach.
        const other = await page.request.get("/api/v1/properties/default");
        assert.equal(other.status(), 404);
        await page.goto("/en/properties");
        await expect(page.getByText("Visitor House").first()).toBeVisible();
        const settings = await page.request.get("/api/v1/login-page/settings");
        assert.equal(settings.status(), 403);
        const users = await (await page.request.get("/api/v1/users")).json();
        assert.deepEqual(
          users.rows.map((row) => row.email),
          [email],
        );
      },
    );

    await t.test("two requests at once open one business", async () => {
      await db.organizationMember.deleteMany({
        where: { role: "owner", user: { email } },
      });
      const both = await Promise.all([own("One"), own("Two")]);
      assert.deepEqual(both.map((r) => r.status()).sort(), [201, 409]);
    });
  } finally {
    await browser.close();
    server.kill();
  }
}

test("sign-up and becoming an owner", { timeout: 300_000 }, async (t) => {
  const mail = await mailServer();
  try {
    await withTestDatabase(
      (db, url) => verify(t, db, url, mail),
      async () => {},
    );
  } finally {
    mail.server.close();
  }
});
