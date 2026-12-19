import type { Prisma } from "@prisma/client";

export async function seedUsers(db: Prisma.TransactionClient) {
  return db.user.upsert({
    where: { id: "default-owner" },
    update: {},
    create: { id: "default-owner", name: "Owner" },
  });
}
