import type { Prisma } from "@prisma/client";

// The owner's organization, with the same ID the organizations migration
// gives an existing owner, so seeding an upgraded database changes nothing.
async function seedOrganization(db: Prisma.TransactionClient, ownerId: string) {
  const id = "org-" + ownerId;
  await db.organization.upsert({
    where: { id },
    update: {},
    create: {
      id,
      name: "My organization",
      members: { create: { userId: ownerId, role: "owner" } },
    },
  });
  return id;
}

export async function seedProperties(
  db: Prisma.TransactionClient,
  ownerId: string,
  ownerRoleId: string,
) {
  const organizationId = await seedOrganization(db, ownerId);
  const property = await db.property.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", name: "Rental House", ownerId, organizationId },
  });
  if (property.ownerId !== ownerId)
    throw new Error("Default property belongs to another owner");
  // Keep the owner's membership without changing a role assigned later.
  await db.membership.upsert({
    where: { userId_propertyId: { userId: ownerId, propertyId: property.id } },
    update: {},
    create: { userId: ownerId, propertyId: property.id, roleId: ownerRoleId },
  });
  const floor = await db.floor.upsert({
    where: { id: "default-floor" },
    update: {},
    create: {
      id: "default-floor",
      number: 1,
      name: "Floor 1",
      propertyId: property.id,
    },
  });
  if (floor.propertyId !== property.id)
    throw new Error("Default floor belongs to another property");
  for (const name of [
    "Standard",
    "Single Room",
    "Studio",
    "1 Bedroom Unit",
    "2 Bedroom Unit",
  ])
    await db.roomType.upsert({ where: { name }, update: {}, create: { name } });
}
