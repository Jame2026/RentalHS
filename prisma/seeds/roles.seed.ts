import type { Prisma } from "@prisma/client";

export async function seedRoles(db: Prisma.TransactionClient) {
  return db.role.upsert({
    where: { code: "owner" },
    update: {},
    create: { code: "owner", name: "Owner" },
  });
}
