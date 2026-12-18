import { PrismaClient } from "@prisma/client";
import { seedUsers } from "./seeds/users.seed.ts";
import { seedRoles } from "./seeds/roles.seed.ts";
import { seedPermissions } from "./seeds/permissions.seed.ts";
import { seedProperties } from "./seeds/properties.seed.ts";
import { seedSettings } from "./seeds/settings.seed.ts";

const db = new PrismaClient();
async function main() {
  await db.$transaction(
    async (tx) => {
      const role = await seedRoles(tx);
      await seedPermissions(tx, role.id);
      const owner = await seedUsers(tx, role.id);
      await seedProperties(tx, owner.id);
      await seedSettings(tx);
    },
    { timeout: 30000 },
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
