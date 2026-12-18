import type { Prisma } from "@prisma/client";

export async function seedUsers(db: Prisma.TransactionClient, roleId: string) {
  const owner = await db.user.upsert({
    where: { id: "default-owner" },
    update: {},
    create: { id: "default-owner", name: "Owner" },
  });
  const key = { userId: owner.id, roleId };
  await db.userRole.upsert({
    where: { userId_roleId: key },
    update: {},
    create: key,
  });
  return owner;
}
