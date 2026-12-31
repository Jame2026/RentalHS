import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";

// Lets Node load the source modules, which import without file extensions.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith(".")) throw error;
      return next(specifier + ".ts", context);
    }
  },
});

test("the app client limits signed-in work to the user's rows", async () => {
  await withTestDatabase(
    async (owner, url) => {
      const password = randomBytes(16).toString("hex");
      const script = readFileSync("prisma/sql/app-role.sql", "utf8");
      // The script is one DO block plus single statements.
      const end = script.indexOf("END $$;") + "END $$;".length;
      const statements = [
        script.slice(0, end),
        ...script
          .slice(end)
          .replace(/^\s*--.*$/gm, "")
          .split(";"),
      ].filter((statement) => statement.trim());
      for (const statement of statements)
        await owner.$executeRawUnsafe(statement);
      await owner.$executeRawUnsafe(
        `ALTER ROLE rhms_app PASSWORD '${password}'`,
      );
      const appUrl = new URL(url);
      appUrl.username = "rhms_app";
      appUrl.password = password;

      const people = {};
      for (const name of ["alice", "bob"]) {
        const user = await owner.user.create({
          data: { name, email: name + "@example.test" },
        });
        const property = await owner.property.create({
          data: {
            name,
            owner: { connect: { id: user.id } },
            organization: {
              create: {
                name,
                members: { create: { userId: user.id, role: "owner" } },
              },
            },
          },
        });
        people[name] = { user, property };
      }
      const { alice, bob } = people;

      process.env.DATABASE_URL = url;
      process.env.DATABASE_APP_URL = appUrl.href;
      const { prisma, ownerPrisma } =
        await import("../../../src/backend/database/prisma.ts");
      const { requestContext, identifyUser } =
        await import("../../../src/backend/server/request-context.ts");
      const as = (person, work) =>
        requestContext.run(new Request("http://localhost"), async () => {
          if (person) identifyUser(person.user.id);
          return await work();
        });
      const seen = async () =>
        (await prisma.property.findMany({ select: { id: true } })).map(
          (row) => row.id,
        );
      try {
        assert.deepEqual(await as(alice, seen), [alice.property.id]);
        assert.deepEqual(await as(bob, seen), [bob.property.id]);

        // Nobody identified, and no request at all: no rows.
        assert.deepEqual(await as(null, seen), []);
        assert.deepEqual(await seen(), []);
        assert.deepEqual(await prisma.$queryRaw`SELECT id FROM properties`, []);

        // Many overlapping requests share the pool without crossing over.
        const turns = Array.from({ length: 40 }, (_, i) =>
          i % 3 === 2 ? null : [alice, bob][i % 3],
        );
        assert.deepEqual(
          await Promise.all(turns.map((person) => as(person, seen))),
          turns.map((person) => (person ? [person.property.id] : [])),
        );

        await as(alice, async () => {
          const [list, total, raw] = await prisma.$transaction(
            [
              prisma.property.findMany({ select: { id: true } }),
              prisma.property.count(),
              prisma.$queryRaw`SELECT id FROM properties FOR UPDATE`,
            ],
            { isolationLevel: "RepeatableRead" },
          );
          assert.deepEqual(list, [{ id: alice.property.id }]);
          assert.equal(total, 1);
          assert.deepEqual(raw, [{ id: alice.property.id }]);

          // Interactive: reads its own insert, and rolls back as a whole.
          await assert.rejects(
            prisma.$transaction(
              async (tx) => {
                const floor = await tx.floor.create({
                  data: { propertyId: alice.property.id, number: 7 },
                });
                assert.equal(floor.number, 7);
                throw new Error("undo");
              },
              { isolationLevel: "Serializable" },
            ),
            /undo/,
          );
          assert.equal(await prisma.floor.count(), 0);

          await assert.rejects(
            prisma.floor.create({
              data: { propertyId: bob.property.id, number: 1 },
            }),
            /row-level security/,
          );
          assert.equal(
            await prisma.$executeRaw`UPDATE properties SET name = 'taken'
              WHERE id = ${bob.property.id}`,
            0,
          );

          // A new property is visible to the insert that returns it.
          const added = await prisma.property.create({
            data: {
              name: "second",
              ownerId: alice.user.id,
              organizationId: alice.property.organizationId,
            },
          });
          await ownerPrisma.property.delete({ where: { id: added.id } });
        });

        // The owner of a business manages a property made by someone else.
        const other = await owner.property.create({
          data: {
            name: "staff made",
            ownerId: bob.user.id,
            organizationId: alice.property.organizationId,
          },
        });
        assert.ok((await as(alice, seen)).includes(other.id));

        // The owner client is not restricted.
        assert.ok((await ownerPrisma.property.count()) >= 3);
      } finally {
        await prisma.$disconnect();
        await ownerPrisma.$disconnect();
      }

      // Without the setting, the app client is the owner client.
      execFileSync(
        process.execPath,
        [
          "--experimental-strip-types",
          "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
          "--input-type=module",
          "-e",
          `import { registerHooks } from "node:module";
           registerHooks({ resolve(s, c, next) {
             try { return next(s, c) } catch { return next(s + ".ts", c) } } });
           const m = await import("./src/backend/database/prisma.ts");
           if (m.prisma !== m.ownerPrisma) process.exit(1);
           if ((await m.prisma.property.count()) < 3) process.exit(2);
           await m.prisma.$disconnect();`,
        ],
        { env: { ...process.env, DATABASE_APP_URL: "" }, stdio: "inherit" },
      );
    },
    async () => {},
  );
});
