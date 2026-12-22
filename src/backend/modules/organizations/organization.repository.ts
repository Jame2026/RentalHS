import type { OrganizationRole, PrismaClient } from "@prisma/client";

/**
 * The organization a user works in: the one they own, otherwise the one they
 * joined first. Null for a user who belongs to none, such as platform staff
 * or someone who only rents.
 */
export async function loadOrganization(
  db: Pick<PrismaClient, "organizationMember">,
  userId: string,
): Promise<{ id: string; role: OrganizationRole } | null> {
  const rows = await db.organizationMember.findMany({
    where: { userId, user: { disabledAt: null } },
    select: { organizationId: true, role: true },
    orderBy: { createdAt: "asc" },
  });
  const current = rows.find((row) => row.role === "owner") ?? rows[0];
  return current ? { id: current.organizationId, role: current.role } : null;
}
