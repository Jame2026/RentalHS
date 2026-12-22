import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";

// Runs statements as a login that does not own the tables, for one app user.
async function asUser(db, userId, statement) {
  const steps = [db.$executeRawUnsafe("SET LOCAL ROLE rhms_rls_check")];
  if (userId)
    steps.push(
      db.$queryRaw`SELECT set_config('rhms.user_id', ${userId}, true)`,
    );
  const results = await db.$transaction([...steps, statement]);
  return results.at(-1);
}

test("row-level security limits a non-owner login to its user's properties", async () => {
  await withTestDatabase(
    async (db) => {
      const [alice, bob, admin] = await Promise.all(
        ["alice", "bob", "admin"].map((name) =>
          db.user.create({ data: { name, email: name + "@example.test" } }),
        ),
      );
      const role = await db.role.upsert({
        where: { code: "super_admin" },
        update: {},
        create: { code: "super_admin", name: "Administrator" },
      });
      await db.userRole.create({ data: { userId: admin.id, roleId: role.id } });
      const place = async (owner, name) => {
        const property = await db.property.create({
          data: {
            owner: { connect: { id: owner.id } },
            name,
            organization: {
              create: {
                name,
                members: { create: { userId: owner.id, role: "owner" } },
              },
            },
          },
        });
        const floor = await db.floor.create({
          data: { propertyId: property.id, number: 1 },
        });
        const room = await db.room.create({
          data: { floorId: floor.id, unit: name + "-1", rent: "100" },
        });
        const tenant = await db.tenant.create({
          data: { name: name + " tenant", propertyId: property.id },
        });
        return { property, floor, room, tenant };
      };
      const a = await place(alice, "Alpha");
      const b = await place(bob, "Beta");

      await db.$executeRawUnsafe("CREATE ROLE rhms_rls_check NOLOGIN");
      await db.$executeRawUnsafe(
        "GRANT USAGE ON SCHEMA public TO rhms_rls_check",
      );
      await db.$executeRawUnsafe(
        "GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO rhms_rls_check",
      );

      const ids = (rows) => rows.map((row) => row.id).sort();
      const read = (userId, table) =>
        asUser(
          db,
          userId,
          db.$queryRawUnsafe(`SELECT "id" FROM "${table}" ORDER BY "id"`),
        );

      // Each owner sees only their own property and what hangs off it.
      assert.deepEqual(ids(await read(alice.id, "properties")), [
        a.property.id,
      ]);
      assert.deepEqual(ids(await read(alice.id, "rooms")), [a.room.id]);
      assert.deepEqual(ids(await read(alice.id, "tenants")), [a.tenant.id]);
      assert.deepEqual(ids(await read(bob.id, "floors")), [b.floor.id]);

      // No user set means no rows.
      assert.deepEqual(await read(null, "properties"), []);
      assert.deepEqual(await read(null, "rooms"), []);

      // A platform administrator sees every property, the seeded one too.
      assert.deepEqual(
        ids(await read(admin.id, "properties")),
        ids(await db.property.findMany({ select: { id: true } })),
      );

      // A member sees the property they were added to.
      const staff = await db.role.findFirstOrThrow({
        where: { code: { not: "super_admin" } },
      });
      await db.membership.create({
        data: { userId: bob.id, propertyId: a.property.id, roleId: staff.id },
      });
      assert.deepEqual(
        ids(await read(bob.id, "properties")),
        [a.property.id, b.property.id].sort(),
      );

      // Writing into someone else's property is refused.
      await assert.rejects(
        asUser(
          db,
          alice.id,
          db.$executeRaw`INSERT INTO "floors" ("id", "property_id", "number")
            VALUES ('rls-floor', ${b.property.id}, 9)`,
        ),
        /row-level security/,
      );

      // The table owner, which runs migrations and the app today, is
      // unaffected: with no user set it still sees both properties.
      assert.deepEqual(
        ids(
          await db.property.findMany({
            where: { id: { in: [a.property.id, b.property.id] } },
            select: { id: true },
          }),
        ),
        [a.property.id, b.property.id].sort(),
      );
    },
    async () => {},
  );
});
