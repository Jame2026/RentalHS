import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { logActivity } from "../audit-logs/activity.service";
import { lockUser, revokeAll } from "./security";

export async function disableAccount(actorId: string, targetId: string) {
  if (actorId === targetId) throw new AppError("FORBIDDEN");
  await prisma.$transaction(async (tx) => {
    for (const id of [actorId, targetId].sort()) await lockUser(tx, id);
    const admin = await tx.user.findFirst({
      where: {
        id: actorId,
        disabledAt: null,
        roles: { some: { role: { code: "super_admin" } } },
      },
      select: { id: true },
    });
    if (!admin) throw new AppError("FORBIDDEN");
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { disabledAt: true },
    });
    if (!target) throw new AppError("NOT_FOUND");
    if (!target.disabledAt) {
      await tx.user.update({
        where: { id: targetId },
        data: { disabledAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: "account.disable",
          entity: "user",
          entityId: targetId,
        },
      });
      await logActivity(tx, {
        actorId,
        recordId: targetId,
        action: "user.deactivate",
        before: { active: true },
        after: { active: false },
      });
    }
    await revokeAll(tx, targetId);
  });
}
