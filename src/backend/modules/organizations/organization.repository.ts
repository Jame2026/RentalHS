import type { PrismaClient } from "@prisma/client";

/**
 * The organization a user works in: the one they own, otherwise the one they
 * joined first. Null for a user who belongs to none, such as platform staff.
 */
export async function loadOrganizationId(
  db: Pick<PrismaClient, "organizationMember">,
  userId: string,
): Promise<string | null> {
  const rows = await db.organizationMember.findMany({
    where: { userId, user: { disabledAt: null } },
    select: { organizationId: true, role: true },
    orderBy: { createdAt: "asc" },
  });
  const owned = rows.find((row) => row.role === "owner");
  return (owned ?? rows[0])?.organizationId ?? null;
}
