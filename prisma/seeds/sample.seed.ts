import type { Prisma } from "@prisma/client";
import { localDate } from "../../src/shared/utils/date.ts";

// An example property for trying the pages: 3 floors and 9 rooms, of which 6
// are occupied, 2 available and 1 under maintenance.
const code = "SAMPLE-001";
const rooms: [unit: string, type: string, rent: number, tenant?: string][] = [
  ["101", "Studio", 170, "Sok Dara"],
  ["102", "Studio", 170, "Chan Sreyneang"],
  ["103", "Single Room", 130],
  ["201", "1 Bedroom Unit", 240, "Kim Vanna"],
  ["202", "1 Bedroom Unit", 240, "Sam Lee"],
  ["203", "Studio", 180],
  ["301", "2 Bedroom Unit", 330, "Chea Pisey"],
  ["302", "1 Bedroom Unit", 250, "Ros Sophea"],
  ["303", "Studio", 180],
];

export async function createSample(tx: Prisma.TransactionClient) {
  if (await tx.property.findUnique({ where: { code } })) return null;
  const role = await tx.role.findUniqueOrThrow({ where: { code: "owner" } });
  const owner = await tx.user.findUniqueOrThrow({
    where: { id: "default-owner" },
  });
  const { organizationId } = await tx.organizationMember.findFirstOrThrow({
    where: { userId: owner.id, role: "owner" },
  });
  const property = await tx.property.create({
    data: {
      code,
      name: "Sample Residences",
      type: "apartment",
      address: "12, St. 271",
      district: "Khan Chamkarmon",
      province: "Phnom Penh",
      country: "Cambodia",
      ownerName: "Sample Owner",
      ownerPhone: "012 345 678",
      dueDay: 5,
      rates: {
        create: [
          { utility: "electricity" as const, unitPrice: "0.25" },
          { utility: "water" as const, unitPrice: "0.5" },
        ].map((rate) => ({
          ...rate,
          effectiveFrom: new Date("2000-01-01T00:00:00Z"),
        })),
      },
      description: "Example property. Archive it when you no longer need it.",
      ownerId: owner.id,
      organizationId,
      memberships: { create: { userId: owner.id, roleId: role.id } },
      floors: {
        create: [1, 2, 3].map((number) => ({
          number,
          name: `Floor ${number}`,
        })),
      },
    },
    include: { floors: true },
  });
  const startDate = new Date(localDate() + "T00:00:00Z");
  for (const [unit, type, rent, tenant] of rooms) {
    const floor = property.floors.find((row) => row.number === Number(unit[0]));
    await tx.room.create({
      data: {
        unit,
        rent,
        capacity: 2,
        maintenance: unit === "303",
        floor: { connect: { id: floor!.id } },
        roomType: {
          connectOrCreate: { where: { name: type }, create: { name: type } },
        },
        contracts: tenant
          ? {
              create: {
                status: "active",
                startDate,
                rent,
                tenants: {
                  create: {
                    isPrimary: true,
                    tenant: {
                      create: { name: tenant, propertyId: property.id },
                    },
                  },
                },
              },
            }
          : undefined,
      },
    });
  }
  return property.id;
}
