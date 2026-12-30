import { Prisma, type PrismaClient } from "@prisma/client";
import type { SignUpInput } from "@/shared/schemas/user-admin.schema";
import { logActivity } from "../audit-logs/activity.service";
import { lockUser, throttle } from "../auth/security";
import { issueToken } from "./user.actions";
import { deliverLink } from "./user.mail";

/**
 * Creates an account without a password, role or organization, and emails a
 * link to set the password. Only the mailbox's owner can finish, so nobody can
 * prepare an account with someone else's address. An unfinished sign-up gets a
 * fresh link; an address already in use is left alone and not reported.
 */
export async function signUp(
  db: PrismaClient,
  { name, email, phone }: SignUpInput,
  locale: string,
) {
  if (!(await throttle("sign-up", email, 3, 3600))) return;
  const issued = await db
    .$transaction(async (tx) => {
      const known = await tx.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      });
      if (known) {
        await lockUser(tx, known.id);
        const unfinished = await tx.user.updateMany({
          where: {
            id: known.id,
            passwordHash: null,
            invitedAt: { not: null },
            disabledAt: null,
          },
          data: { invitedAt: new Date() },
        });
        return unfinished.count ? issueToken(tx, "invite", known.id) : null;
      }
      const user = await tx.user.create({
        data: { name, email, phone: phone || null, invitedAt: new Date() },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "user.sign-up",
          entity: "user",
          entityId: user.id,
        },
      });
      await logActivity(tx, {
        actorId: user.id,
        action: "user.create",
        recordId: user.id,
      });
      return issueToken(tx, "invite", user.id);
    })
    .catch((error: unknown) => {
      // The same address signed up twice at once; the other request goes on.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        return null;
      throw error;
    });
  if (issued)
    await deliverLink({ kind: "signup", to: email, name, locale, ...issued });
}
