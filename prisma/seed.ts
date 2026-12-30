import { PrismaClient } from "@prisma/client";
import { seedUsers } from "./seeds/users.seed.ts";
import { seedRoles } from "./seeds/roles.seed.ts";
import { seedPermissions } from "./seeds/permissions.seed.ts";
import { seedProperties } from "./seeds/properties.seed.ts";
import { seedSettings } from "./seeds/settings.seed.ts";
import { seedAgreementTemplate } from "./seeds/agreement-template.seed.ts";

const db = new PrismaClient();
async function main() {
  await db.$transaction(
    async (tx) => {
      const roles = await seedRoles(tx);
      await seedPermissions(tx, roles);
      const owner = await seedUsers(tx);
      await seedProperties(tx, owner.id, roles.owner);
      await seedSettings(tx);
      await seedAgreementTemplate(tx);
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
