import assert from "node:assert/strict";
import test from "node:test";
import { register as registerCommonJs } from "tsx/cjs/api";
import { register } from "tsx/esm/api";
import { withTestDatabase } from "../../setup/database.mjs";

// User administration against a throwaway PostgreSQL in Docker. Every record
// here is synthetic and disappears with the container; the real database is
// never touched. The app modules use "@/" imports, so tsx loads them.
register();
registerCommonJs();

const rejects = (promise, code) =>
  assert.rejects(promise, (error) => error.code === code, code);
const password = "synthetic user password";
const tokenOf = (delivery) => {
  assert.equal(delivery.sent, "link", "email is not set up in tests");
  return new URLSearchParams(new URL(delivery.link).hash.slice(1)).get("token");
};

async function run(t, db, url) {
  // Point the app's own database client at the test database, never .env.
  assert.match(url, /^postgresql:\/\/postgres:[^@]+@127\.0\.0\.1:\d+\/fresh$/);
  process.env.DATABASE_URL = url;
  process.env.DEMO_MODE = "false";
  // Empty, not deleted: Prisma loads .env and would fill in a missing one, and
  // the test would then send real email.
  process.env.SMTP_HOST = "";
  const {
    createUser,
    updateUser,
    setUserActive,
    resendInvitation,
    sendPasswordReset,
    acceptInvitation,
    confirmEmail,
  } = await import("../../../src/backend/modules/users/user.actions.ts");
  const { listUsers, loadAdminActor, userDetail, findManaged } =
    await import("../../../src/backend/modules/users/user.repository.ts");
  const { canOpenUsers } =
    await import("../../../src/backend/modules/users/user.policy.ts");
  const { passwordSignIn } =
    await import("../../../src/backend/modules/auth/session.service.ts");
  const { resetPassword } =
    await import("../../../src/backend/modules/auth/recovery.service.ts");
  const { requestContext, setClientAddress } =
    await import("../../../src/backend/server/request-context.ts");
  const { userListQuerySchema } =
    await import("../../../src/shared/schemas/user-admin.schema.ts");
  const { prisma } = await import("../../../src/backend/database/prisma.ts");

  const query = (values = {}) => userListQuerySchema.parse(values);
  const options = { locale: "en", photo: null };
  const organizationId = "org-default-owner";
  const roleId = async (code) =>
    (await db.role.findUniqueOrThrow({ where: { code } })).id;
  const freshLimits = () => db.authThrottle.deleteMany();
  // Signs in as a browser would reach the API: through the request context.
  const signIn = (email, secret, ip = "203.0.113.10") => {
    const request = new Request("http://127.0.0.1/api/auth/callback");
    setClientAddress(request, ip);
    return requestContext.run(request, () =>
      passwordSignIn({ email, password: secret }),
    );
  };

  // The roles table on a fresh database has no Super Admin; this test adds
  // one, and makes the seeded owner one.
  const superRole = await db.role.create({
    data: { code: "super_admin", name: "Super Admin" },
  });
  await db.userRole.create({
    data: { userId: "default-owner", roleId: superRole.id },
  });
  const root = await loadAdminActor(db, {
    userId: "default-owner",
    organizationId,
  });
  assert.equal(root.role, "super_admin");

  async function invited(input, actor = root) {
    await freshLimits();
    const result = await createUser(
      db,
      actor,
      { phone: "", ...input },
      options,
    );
    return { id: result.id, token: tokenOf(result.delivery) };
  }
  async function member(input, actor = root) {
    const { id, token } = await invited(input, actor);
    await acceptInvitation(db, token, password);
    return id;
  }

  await t.test("unique email, case-insensitive", async () => {
    await invited({
      name: "Test Unique",
      email: "unique@example.test",
      role: "staff",
    });
    await rejects(
      createUser(
        db,
        root,
        {
          name: "Other",
          email: "UNIQUE@example.test",
          role: "staff",
          phone: "",
        },
        options,
      ),
      "CONFLICT",
    );
  });

  await t.test(
    "invitation: one-time link, own password, then sign-in",
    async () => {
      const { id, token } = await invited({
        name: "Test Invitee",
        email: "invitee@example.test",
        role: "manager",
      });
      const user = await db.user.findUniqueOrThrow({ where: { id } });
      assert.equal(user.passwordHash, null, "no password is set by the admin");
      assert.equal(
        (await findManaged(db, root, id)).row.invitationPending,
        true,
      );
      // Only the hash is stored.
      const stored = await db.verificationToken.findFirstOrThrow({
        where: { identifier: "invite:" + id },
      });
      assert.notEqual(stored.token, token);
      assert.ok(stored.expires - Date.now() > 47 * 3600e3);
      assert.ok(stored.expires - Date.now() <= 48 * 3600e3);
      // The new manager can reach the organization's property.
      assert.equal(
        await db.membership.count({
          where: { userId: id, role: { code: "manager" } },
        }),
        await db.property.count({ where: { organizationId } }),
      );
      await acceptInvitation(db, token, password);
      await rejects(acceptInvitation(db, token, password), "INVALID_INPUT");
      assert.ok(await signIn("invitee@example.test", password));
      assert.equal(
        (await findManaged(db, root, id)).row.invitationPending,
        false,
      );
    },
  );

  await t.test(
    "an expired invitation is refused; a resent one works",
    async () => {
      const { id, token } = await invited({
        name: "Test Late",
        email: "late@example.test",
        role: "staff",
      });
      await db.verificationToken.updateMany({
        where: { identifier: "invite:" + id },
        data: { expires: new Date(Date.now() - 1000) },
      });
      await rejects(acceptInvitation(db, token, password), "INVALID_INPUT");
      const again = tokenOf(await resendInvitation(db, root, id, "en"));
      await rejects(acceptInvitation(db, token, password), "INVALID_INPUT");
      await acceptInvitation(db, again, password);
      // Accepted invitations cannot be resent.
      await rejects(resendInvitation(db, root, id, "en"), "CONFLICT");
    },
  );

  await t.test("login time and IP are recorded on success only", async () => {
    const id = await member({
      name: "Test Login",
      email: "login@example.test",
      role: "staff",
    });
    assert.equal(
      await signIn("login@example.test", "wrong password", "198.51.100.1"),
      null,
    );
    let user = await db.user.findUniqueOrThrow({ where: { id } });
    assert.equal(user.lastLoginAt, null);
    assert.ok(
      await signIn("login@example.test", password, "::ffff:198.51.100.23"),
    );
    user = await db.user.findUniqueOrThrow({ where: { id } });
    assert.equal(user.lastLoginIp, "198.51.100.23");
    assert.ok(Date.now() - user.lastLoginAt < 60_000);
    assert.ok(await signIn("login@example.test", password, "2001:db8::7"));
    const row = (await findManaged(db, root, id)).row;
    assert.equal(row.lastLoginIp, "2001:db8::7");
  });

  await t.test(
    "a deactivated user cannot sign in and keeps their records",
    async () => {
      const id = await member({
        name: "Test Leaver",
        email: "leaver@example.test",
        role: "staff",
      });
      assert.ok(await signIn("leaver@example.test", password));
      assert.equal(await db.session.count({ where: { userId: id } }), 1);
      await setUserActive(db, root, id, false);
      assert.equal(await db.session.count({ where: { userId: id } }), 0);
      assert.equal(await signIn("leaver@example.test", password), null);
      assert.ok(await db.user.findUnique({ where: { id } }), "never deleted");
      assert.ok(await db.membership.count({ where: { userId: id } }));
      await setUserActive(db, root, id, true);
      assert.ok(await signIn("leaver@example.test", password));
    },
  );

  await t.test(
    "nobody deactivates themselves or changes their own role",
    async () => {
      await rejects(setUserActive(db, root, root.userId, false), "FORBIDDEN");
      const self = await db.user.findUniqueOrThrow({
        where: { id: root.userId },
      });
      await rejects(
        updateUser(
          db,
          root,
          root.userId,
          {
            name: self.name ?? "Owner",
            email: "root@example.test",
            role: "staff",
            phone: "",
          },
          options,
        ),
        "FORBIDDEN",
      );
    },
  );

  await t.test("only a Super Admin manages a Super Admin", async () => {
    const ownerId = await member({
      name: "Test Co-owner",
      email: "coowner@example.test",
      role: "owner",
    });
    const owner = await loadAdminActor(db, { userId: ownerId, organizationId });
    assert.equal(owner.role, "owner");
    const input = {
      name: "Owner",
      email: "root@example.test",
      role: "super_admin",
      phone: "",
    };
    await rejects(
      updateUser(db, owner, root.userId, input, options),
      "FORBIDDEN",
    );
    await rejects(setUserActive(db, owner, root.userId, false), "FORBIDDEN");
    await rejects(resendInvitation(db, owner, root.userId, "en"), "FORBIDDEN");
    await freshLimits();
    await rejects(
      createUser(
        db,
        owner,
        {
          name: "Test Escalate",
          email: "escalate@example.test",
          role: "super_admin",
          phone: "",
        },
        options,
      ),
      "FORBIDDEN",
    );
    const list = await listUsers(db, owner, query());
    assert.deepEqual(list.roles, ["owner", "manager", "staff"]);
    assert.equal(list.businesses, null, "owners see no other business");
    assert.ok(list.rows.every((row) => row.businesses.length === 0));
    const rootRow = list.rows.find((row) => row.id === root.userId);
    assert.deepEqual(rootRow.can, {
      edit: false,
      deactivate: false,
      activate: false,
    });
  });

  await t.test(
    "two Super Admins removing each other at once leave one active",
    async () => {
      const otherId = await member({
        name: "Test Second Admin",
        email: "second@example.test",
        role: "super_admin",
      });
      const other = await loadAdminActor(db, {
        userId: otherId,
        organizationId,
      });
      assert.equal(other.role, "super_admin");
      const results = await Promise.allSettled([
        setUserActive(db, root, otherId, false),
        setUserActive(db, other, root.userId, false),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(
        results.find((r) => r.status === "rejected").reason.code,
        "CONFLICT",
      );
      const active = await db.user.count({
        where: {
          disabledAt: null,
          roles: { some: { role: { code: "super_admin" } } },
        },
      });
      assert.equal(active, 1);
      // Restore whichever was deactivated, for the tests below.
      await db.user.updateMany({
        where: { id: { in: [otherId, root.userId] } },
        data: { disabledAt: null },
      });
    },
  );

  await t.test(
    "managers, staff and other organizations are kept out",
    async () => {
      const managerId = await member({
        name: "Test Manager Only",
        email: "manager-only@example.test",
        role: "manager",
      });
      const staffId = await member({
        name: "Test Staff Only",
        email: "staff-only@example.test",
        role: "staff",
      });
      for (const userId of [managerId, staffId])
        assert.equal(
          canOpenUsers(await loadAdminActor(db, { userId, organizationId })),
          false,
        );
      // A separate business with its own owner.
      const outsider = await db.user.create({
        data: { name: "Test Outsider", email: "outsider@example.test" },
      });
      await db.organization.create({
        data: {
          id: "org-outsider",
          name: "Other business",
          members: { create: { userId: outsider.id, role: "owner" } },
        },
      });
      await db.property.create({
        data: {
          name: "Other",
          ownerId: outsider.id,
          organizationId: "org-outsider",
          memberships: {
            create: { userId: outsider.id, roleId: await roleId("owner") },
          },
        },
      });
      const outsiderActor = await loadAdminActor(db, {
        userId: outsider.id,
        organizationId: "org-outsider",
      });
      assert.equal(outsiderActor.role, "owner");
      await rejects(findManaged(db, outsiderActor, managerId), "NOT_FOUND");
      await rejects(
        setUserActive(db, outsiderActor, managerId, false),
        "NOT_FOUND",
      );
      const theirs = await listUsers(db, outsiderActor, query());
      assert.deepEqual(
        theirs.rows.map((row) => row.id),
        [outsider.id],
      );
      const coOwner = await db.user.findFirstOrThrow({
        where: { email: "coowner@example.test" },
      });
      const owner = await loadAdminActor(db, {
        userId: coOwner.id,
        organizationId,
      });
      await rejects(findManaged(db, owner, outsider.id), "NOT_FOUND");
      // A Super Admin sees the other business's owner, even before it has a
      // property, but cannot bring them into their own business.
      const newcomer = await db.user.create({
        data: { name: "Test Newcomer", email: "newcomer@example.test" },
      });
      await db.organization.create({
        data: {
          name: "New business",
          members: { create: { userId: newcomer.id, role: "owner" } },
        },
      });
      await rejects(findManaged(db, owner, newcomer.id), "NOT_FOUND");
      // Their staff, and a sign-up that never started a business.
      const helper = await db.user.create({
        data: {
          name: "Test Helper",
          email: "helper@example.test",
          memberships: {
            create: {
              property: {
                connect: {
                  id: (
                    await db.property.findFirstOrThrow({
                      where: { organizationId: "org-outsider" },
                    })
                  ).id,
                },
              },
              role: { connect: { code: "manager" } },
            },
          },
        },
      });
      const signedUp = await db.user.create({
        data: { name: "Test Sign-up", email: "signed-up@example.test" },
      });
      const ids = async (values) =>
        (await listUsers(db, root, query({ size: "50", ...values }))).rows.map(
          (row) => row.id,
        );
      assert.deepEqual(
        (await ids({ business: "org-outsider" })).sort(),
        [outsider.id, helper.id].sort(),
      );
      assert.ok((await ids({ business: "none" })).includes(signedUp.id));
      assert.ok(!(await ids({ business: "none" })).includes(helper.id));
      assert.ok((await ids({ role: "none" })).includes(signedUp.id));
      for (const id of [helper.id, signedUp.id])
        await rejects(findManaged(db, owner, id), "NOT_FOUND");
      // The filter gives an owner nothing beyond their own business.
      const own = await listUsers(
        db,
        owner,
        query({ business: "org-outsider", size: "50" }),
      );
      assert.ok(own.rows.every((row) => row.id !== helper.id));
      // An account without a role can be edited and keeps having none.
      await updateUser(
        db,
        root,
        signedUp.id,
        {
          name: "Test Renamed",
          email: "signed-up@example.test",
          role: null,
          phone: "",
        },
        options,
      );
      assert.equal((await findManaged(db, root, signedUp.id)).row.role, null);
      const expected = [
        [outsider, "owner", ["Other business"]],
        [newcomer, "owner", ["New business"]],
        [helper, "manager", ["Other business"]],
        [signedUp, null, []],
      ];
      for (const [{ id, name, email }, role, names] of expected) {
        const list = await listUsers(db, root, query({ q: email }));
        assert.deepEqual(
          list.rows.map((row) => [
            row.id,
            row.role,
            row.businesses,
            row.roleFixed,
          ]),
          [[id, role, names, true]],
        );
        await rejects(
          updateUser(
            db,
            root,
            id,
            { name, email, role: "staff", phone: "" },
            options,
          ),
          "FORBIDDEN",
        );
        assert.equal(
          await db.organizationMember.count({
            where: { userId: id, organizationId },
          }),
          0,
        );
      }
    },
  );

  await t.test("search, filters, sorting and pagination", async () => {
    const staff = await roleId("staff");
    const manager = await roleId("manager");
    const day = 864e5;
    const logins = [0, 3 * day, 20 * day, 60 * day, null];
    const ids = [];
    for (let i = 1; i <= 12; i++) {
      const user = await db.user.create({
        data: {
          name:
            i === 12 ? "សុខា តេស្ត" : `Test Row ${String(i).padStart(2, "0")}`,
          email: `row${i}@list.example.test`,
          disabledAt: i % 4 === 0 ? new Date() : null,
          lastLoginAt:
            logins[i % 5] === null
              ? null
              : new Date(Date.now() - logins[i % 5]),
          memberships: {
            create: {
              propertyId: "default",
              roleId: i % 3 === 0 ? manager : staff,
            },
          },
        },
      });
      ids.push(user.id);
    }
    const rows = (values) =>
      listUsers(db, root, query({ q: "list.example", ...values }));

    let page = await rows({});
    assert.equal(page.total, 12);
    assert.equal(page.rows.length, 10);
    assert.equal(page.rows[0].name, "Test Row 01", "A–Z by default");
    assert.equal(page.rows.at(-1).name, "Test Row 10");
    page = await rows({ page: "2" });
    assert.deepEqual(
      page.rows.map((r) => r.name),
      ["Test Row 11", "សុខា តេស្ត"],
    );
    page = await rows({ page: "99" });
    assert.equal(page.page, 2, "a page past the end shows the last page");
    page = await rows({ size: "25" });
    assert.equal(page.rows.length, 12);

    assert.equal(
      (await rows({ sort: "name", dir: "desc" })).rows[0].name,
      "សុខា តេស្ត",
    );
    assert.equal(
      (await listUsers(db, root, query({ q: "សុខា" }))).total,
      1,
      "Khmer search",
    );
    assert.equal(
      (await listUsers(db, root, query({ q: "ROW7@LIST" }))).total,
      1,
      "email search",
    );
    assert.equal(
      (await listUsers(db, root, query({ q: "100%_" }))).total,
      0,
      "wildcards are literal",
    );

    assert.equal((await rows({ role: "manager" })).total, 4);
    assert.equal((await rows({ role: "staff" })).total, 8);
    assert.equal((await rows({ role: "owner" })).total, 0);
    assert.equal((await rows({ status: "inactive" })).total, 3);
    assert.equal((await rows({ status: "active" })).total, 9);
    assert.ok(
      (await rows({ status: "inactive" })).rows.every(
        (r) => r.status === "inactive",
      ),
    );
    // logins by i % 5: 0 → now, 1 → 3 days, 2 → 20 days, 3 → 60 days, 4 → never.
    assert.equal((await rows({ login: "today" })).total, 2);
    assert.equal((await rows({ login: "7d" })).total, 5);
    assert.equal((await rows({ login: "30d" })).total, 8);
    assert.equal((await rows({ login: "never" })).total, 2);
    // Row 9: an active manager who never signed in.
    assert.equal(
      (await rows({ role: "manager", status: "active", login: "never" })).total,
      1,
    );

    const byLogin = (await rows({ sort: "lastLogin", dir: "desc", size: "25" }))
      .rows;
    const times = byLogin.map((r) => r.lastLoginAt);
    assert.deepEqual(
      times.slice(-2),
      [null, null],
      "never signed in comes last",
    );
    const known = times.filter(Boolean);
    assert.deepEqual(known, [...known].sort().reverse());
    // Admin Type sorts highest role first.
    const byRole = (await rows({ sort: "role", size: "25" })).rows.map(
      (r) => r.role,
    );
    assert.deepEqual(byRole, [
      ...Array(4).fill("manager"),
      ...Array(8).fill("staff"),
    ]);
    const byStatus = (await rows({ sort: "status", size: "25" })).rows.map(
      (r) => r.status,
    );
    assert.deepEqual(byStatus.slice(0, 9), Array(9).fill("active"));

    const none = await rows({ q: "nobody-matches-this" });
    assert.equal(none.total, 0);
    assert.equal(
      none.empty,
      false,
      "filters hide users; the organization has some",
    );
    // No secrets in what the page receives.
    const text = JSON.stringify(await rows({ size: "50" }));
    assert.doesNotMatch(text, /password|token|\$argon|\$2[aby]\$|scrypt/i);
    await db.user.deleteMany({ where: { id: { in: ids } } });
  });

  await t.test(
    "email changes wait for the new address to confirm",
    async () => {
      const id = await member({
        name: "Test Mover",
        email: "mover@example.test",
        role: "staff",
      });
      const input = {
        name: "Test Mover",
        email: "unique@example.test",
        role: "staff",
        phone: "",
      };
      await freshLimits();
      await rejects(updateUser(db, root, id, input, options), "CONFLICT");
      const result = await updateUser(
        db,
        root,
        id,
        { ...input, email: "moved@example.test" },
        options,
      );
      let user = await db.user.findUniqueOrThrow({ where: { id } });
      assert.equal(
        user.email,
        "mover@example.test",
        "old address until confirmed",
      );
      assert.equal(user.pendingEmail, "moved@example.test");
      await confirmEmail(db, tokenOf(result.delivery));
      user = await db.user.findUniqueOrThrow({ where: { id } });
      assert.equal(user.email, "moved@example.test");
      assert.equal(user.pendingEmail, null);
      assert.ok(await signIn("moved@example.test", password));
    },
  );

  await t.test("password reset link from an administrator", async () => {
    const id = await member({
      name: "Test Forgetful",
      email: "forgetful@example.test",
      role: "staff",
    });
    await freshLimits();
    const token = tokenOf(await sendPasswordReset(db, root, id, "en"));
    await resetPassword(token, "a brand new password");
    assert.ok(await signIn("forgetful@example.test", "a brand new password"));
    // Not for someone who has not accepted their invitation yet.
    const pending = await invited({
      name: "Test Pending",
      email: "pending@example.test",
      role: "staff",
    });
    await rejects(sendPasswordReset(db, root, pending.id, "en"), "CONFLICT");
  });

  await t.test("invitation and reset emails are rate limited", async () => {
    const { id } = await invited({
      name: "Test Busy",
      email: "busy@example.test",
      role: "staff",
    });
    await freshLimits();
    for (let i = 0; i < 3; i++) await resendInvitation(db, root, id, "en");
    await rejects(resendInvitation(db, root, id, "en"), "TOO_MANY_REQUESTS");
  });

  await t.test(
    "role changes and every action are in the activity log",
    async () => {
      const id = await member({
        name: "Test Climber",
        email: "climber@example.test",
        role: "staff",
      });
      await freshLimits();
      await updateUser(
        db,
        root,
        id,
        {
          name: "Test Climber",
          email: "climber@example.test",
          role: "manager",
          phone: "012 345 678",
        },
        options,
      );
      await setUserActive(db, root, id, false);
      await setUserActive(db, root, id, true);
      assert.equal(
        await db.membership.count({
          where: { userId: id, role: { code: "manager" } },
        }),
        await db.property.count({ where: { organizationId } }),
      );
      const actions = (
        await db.auditLog.findMany({
          where: { entity: "user", entityId: id },
          orderBy: { createdAt: "asc" },
        })
      ).map((entry) => entry.action);
      for (const action of [
        "user.create",
        "user.invite",
        "user.invite.accept",
        "user.role.change",
        "user.update",
        "user.deactivate",
        "user.activate",
      ])
        assert.ok(actions.includes(action), action);
      const detail = await userDetail(db, root, id);
      assert.equal(detail.role, "manager");
      assert.equal(detail.phone, "012 345 678");
      assert.ok(
        detail.activity.some((entry) => entry.action === "user.role.change"),
      );
      const change = await db.auditLog.findFirstOrThrow({
        where: { entityId: id, action: "user.role.change" },
      });
      assert.deepEqual(change.metadata, { from: "staff", to: "manager" });
    },
  );

  await prisma.$disconnect();
}

test("user administration", { timeout: 600_000 }, async (t) => {
  await withTestDatabase(
    (db, url) => run(t, db, url),
    async () => {},
  );
});
