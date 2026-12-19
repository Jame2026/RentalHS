import type { Prisma } from "@prisma/client";
import {
  propertyRoles,
  type PropertyRole,
} from "../../src/shared/constants/permissions.ts";

const names: Record<PropertyRole, string> = {
  owner: "Owner",
  manager: "Manager",
  staff: "Staff",
};

export async function seedRoles(db: Prisma.TransactionClient) {
  const ids = {} as Record<PropertyRole, string>;
  for (const code of propertyRoles) {
    const role = await db.role.upsert({
      where: { code },
      update: {},
      create: { code, name: names[code] },
    });
    ids[code] = role.id;
  }
  return ids;
}
