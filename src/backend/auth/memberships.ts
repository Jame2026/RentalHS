import type { PrismaClient } from "@prisma/client";
import { isPropertyRole } from "@/shared/constants/permissions";
import type { PropertyRole } from "./roles";

export async function loadMemberships(
  db: Pick<PrismaClient, "membership">,
  userId: string,
) {
  const rows = await db.membership.findMany({
    where: { userId, user: { disabledAt: null } },
    select: { propertyId: true, role: { select: { code: true } } },
  });
  const memberships = new Map<string, PropertyRole>();
  for (const { propertyId, role } of rows)
    if (isPropertyRole(role.code)) memberships.set(propertyId, role.code);
  return memberships;
}
