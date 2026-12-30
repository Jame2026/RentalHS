import { logActivity } from "../audit-logs/activity.service";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../errors/app-error";
import { lockUser } from "../auth/security";

/**
 * Makes the user a property owner: a new, empty organization of their own.
 * Any rental records and roles in other organizations stay as they are.
 */
export async function createOrganization(
  db: PrismaClient,
  userId: string,
  name: string,
) {
  return db.$transaction(async (tx) => {
    // The lock makes a repeated click a conflict, not a second business.
    if (!(await lockUser(tx, userId))) throw new AppError("UNAUTHENTICATED");
    const owned = await tx.organizationMember.count({
      where: { userId, role: "owner" },
    });
    if (owned) throw new AppError("CONFLICT");
    const { id } = await tx.organization.create({
      data: { name, members: { create: { userId, role: "owner" } } },
      select: { id: true },
    });
    await logActivity(tx, {
      actorId: userId,
      action: "organization.create",
      organizationId: id,
      propertyId: null,
      recordId: id,
    });
    return id;
  });
}
