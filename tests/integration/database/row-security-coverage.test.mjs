import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import { rlsExemptions } from "./rls-exemptions.mjs";

// One statement per entry. A semicolon inside a $$ block does not end one.
function statements(sql) {
  const found = [];
  let current = "";
  const lines = sql.split("\n").filter((line) => !line.trim().startsWith("--"));
  for (const line of lines) {
    current += line + "\n";
    const open = current.split("$$").length % 2 === 0;
    if (open || !line.trimEnd().endsWith(";")) continue;
    found.push(current);
    current = "";
  }
  return found;
}

const script = new URL("../../../prisma/sql/app-role.sql", import.meta.url);

async function asApp(db, userId, statement) {
  const results = await db.$transaction([
    db.$executeRawUnsafe("SET LOCAL ROLE rhms_app"),
    db.$queryRaw`SELECT set_config('rhms.user_id', ${userId}, true)`,
    statement,
  ]);
  return results.at(-1);
}

async function place(db, name) {
  const owner = await db.user.create({
    data: { name, email: name + "@example.test" },
  });
  const property = await db.property.create({
    data: {
      name,
      owner: { connect: { id: owner.id } },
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
    data: { floorId: floor.id, unit: name, rent: "100" },
  });
  const inquiry = await db.listingInquiry.create({
    data: {
      roomId: room.id,
      propertyId: property.id,
      name,
      phone: "012345678",
    },
  });
  return { owner, property, room, inquiry };
}

async function unprotected(db) {
  const tables = await db.$queryRawUnsafe(
    `SELECT c.relname AS name FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
       AND NOT c.relrowsecurity`,
  );
  return tables.map(({ name }) => name).filter((name) => !rlsExemptions[name]);
}

async function check(db) {
  assert.deepEqual(await unprotected(db), []);

  // Twice, to show the setup script is safe to run again.
  const setup = statements(readFileSync(script, "utf8"));
  for (const statement of [...setup, ...setup])
    await db.$executeRawUnsafe(statement);

  const a = await place(db, "alpha");
  const b = await place(db, "beta");
  const run = (statement) => asApp(db, a.owner.id, statement);

  assert.deepEqual(
    await run(db.$queryRaw`SELECT "id" FROM "listing_inquiries"`),
    [{ id: a.inquiry.id }],
  );
  // Another owner's inquiry cannot be changed.
  const changed = await run(
    db.$executeRaw`UPDATE "listing_inquiries" SET "status" = 'closed'
      WHERE "id" = ${b.inquiry.id}`,
  );
  assert.equal(changed, 0);
  // A row cannot join one owner's property to another owner's room.
  await assert.rejects(
    run(db.$executeRaw`INSERT INTO "listing_inquiries"
      ("id", "room_id", "property_id", "name", "phone")
      VALUES ('rls-x', ${b.room.id}, ${a.property.id}, 'x', '1')`),
    /row-level security/,
  );
  // A new tenant can be returned by the insert that creates it.
  const [tenant] = await run(
    db.$queryRaw`INSERT INTO "tenants"
      ("id", "name", "property_id", "updated_at")
      VALUES ('rls-t', 'New', ${a.property.id}, now()) RETURNING "id"`,
  );
  assert.equal(tenant.id, "rls-t");
  await assert.rejects(
    run(db.$executeRaw`DELETE FROM "activity_logs"`),
    /permission denied/,
  );
}

test("every table has a row rule or a reason, and the app login is limited", () =>
  withTestDatabase(check, async () => {}));
