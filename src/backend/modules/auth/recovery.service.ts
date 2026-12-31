import { ownerPrisma } from "../../database/prisma";
import { hashPassword } from "../../auth/password";
import { digest, lockUser, revokeAll, secret, throttle } from "./security";
import { AppError } from "../../errors/app-error";
import { recoveryDelivery } from "../../integrations/email/recovery";
import { mailSender } from "../../integrations/email/smtp";
import { logger } from "../../lib/logger";
import { logActivity } from "../audit-logs/activity.service";
import { deliverLink } from "../users/user.mail";

export async function requestRecovery(email: string, locale: string) {
  const service = recoveryDelivery();
  if (!service && !mailSender()) {
    logger.error("Password reset email not sent", Error("SMTP is not set up"));
    return;
  }
  if (!(await throttle("recovery", email, 3, 900))) return;
  const user = await ownerPrisma.user.findUnique({
    where: { email },
    select: { id: true, name: true },
  });
  if (!user) return;
  const token = secret();
  const expires = new Date(Date.now() + 15 * 60 * 1000);
  const identifier = "reset:" + user.id;
  const hash = digest(token);
  const issued = await ownerPrisma.$transaction(async (tx) => {
    if (!(await lockUser(tx, user.id))) return false;
    const account = await tx.user.findFirst({
      where: {
        id: user.id,
        email,
        emailVerified: { not: null },
        disabledAt: null,
      },
      select: { id: true },
    });
    if (!account) return false;
    await tx.verificationToken.deleteMany({ where: { identifier } });
    await tx.verificationToken.create({
      data: { identifier, token: hash, expires },
    });
    return true;
  });
  if (!issued) return;
  try {
    if (service) await service(email, token, expires);
    else {
      const { sent } = await deliverLink({
        kind: "forgot",
        to: email,
        name: user.name ?? "",
        token,
        expires,
        locale,
      });
      if (sent !== "email") throw Error("Recovery email failed");
    }
  } catch (error) {
    await ownerPrisma.verificationToken.deleteMany({ where: { token: hash } });
    throw error;
  }
}

export async function resetPassword(token: string, password: string) {
  const hash = digest(token);
  const entry = await ownerPrisma.verificationToken.findUnique({
    where: { token: hash },
  });
  if (
    !entry ||
    !entry.identifier.startsWith("reset:") ||
    entry.expires <= new Date()
  )
    throw new AppError("INVALID_INPUT");
  const userId = entry.identifier.slice("reset:".length);
  const passwordHash = await hashPassword(password);
  await ownerPrisma.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) throw new AppError("INVALID_INPUT");
    const claimed = await tx.verificationToken.deleteMany({
      where: {
        identifier: entry.identifier,
        token: hash,
        expires: { gt: new Date() },
      },
    });
    if (claimed.count !== 1) throw new AppError("INVALID_INPUT");
    const changed = await tx.user.updateMany({
      where: { id: userId, disabledAt: null, emailVerified: { not: null } },
      data: { passwordHash },
    });
    if (changed.count !== 1) throw new AppError("INVALID_INPUT");
    await revokeAll(tx, userId);
    await tx.auditLog.create({
      data: {
        userId,
        action: "password.reset",
        entity: "user",
        entityId: userId,
      },
    });
    await logActivity(tx, {
      actorId: userId,
      action: "user.password.reset.complete",
      recordId: userId,
    });
  });
}
