import { credentialsSchema } from "@/shared/schemas/auth.schema";
import { application } from "../../config/application";
import { matchesPassword } from "../../auth/password";
import { ownerPrisma } from "../../database/prisma";
import { normalizeIp } from "../../lib/client-ip";
import { clientAddress } from "../../server/request-context";
import { logAuthActivity } from "../audit-logs/activity.service";
import {
  digest,
  lockUser,
  rememberedSeconds,
  secret,
  sessionSeconds,
  throttle,
} from "./security";

export async function startSession(
  userId: string,
  expectedHash?: string,
  remember = false,
) {
  return ownerPrisma.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) return null;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    if (
      user.disabledAt ||
      (expectedHash !== undefined &&
        (user.passwordHash !== expectedHash || !user.emailVerified))
    )
      return null;
    const sid = secret();
    const seconds = remember ? rememberedSeconds : sessionSeconds;
    const expires = new Date(Date.now() + seconds * 1000);
    await tx.session.deleteMany({
      where: { userId, expires: { lte: new Date() } },
    });
    await tx.session.create({
      data: { userId, sessionToken: digest(sid), expires },
    });
    // Recorded on successful sign-in only; failures never reach this point.
    await tx.user.update({
      where: { id: userId },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: normalizeIp(clientAddress()),
      },
    });
    return { id: user.id, name: user.name, email: user.email, sid };
  });
}

export async function passwordSignIn(input: unknown) {
  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success || application.demo) return null;
  const { email, password, remember } = parsed.data;
  if (
    !(await throttle("login", "global", 100, 60)) ||
    !(await throttle("password", email, 10, 600))
  )
    return null;
  const user = await ownerPrisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });
  const valid = await matchesPassword(password, user?.passwordHash ?? null);
  if (!valid || !user?.passwordHash) {
    await logAuthActivity(ownerPrisma, {
      action: "auth.sign_in.failed",
      matchedUserId: user?.id ?? null,
    });
    return null;
  }
  return startSession(user.id, user.passwordHash, remember);
}

export async function activeSession(sid: string, userId: string) {
  return ownerPrisma.session.findFirst({
    where: {
      sessionToken: digest(sid),
      userId,
      expires: { gt: new Date() },
      user: { disabledAt: null },
    },
    select: { expires: true },
  });
}

export async function signOutSession(sid: string, userId: string) {
  const removed = await ownerPrisma.session.deleteMany({
    where: { sessionToken: digest(sid), userId },
  });
  if (removed.count)
    await logAuthActivity(ownerPrisma, {
      action: "auth.sign_out",
      matchedUserId: userId,
    });
}
