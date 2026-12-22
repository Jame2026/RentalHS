import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../database/prisma";

export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const secret = () => randomBytes(32).toString("base64url");
export const sessionSeconds = 8 * 60 * 60;
// With "Remember me". The session row holds the real expiry of either kind.
export const rememberedSeconds = 30 * 24 * 60 * 60;

// All session creation, reset and disabling paths lock the same user first.
export async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM users WHERE id=${userId} FOR UPDATE`;
  return locked.length === 1;
}

export async function throttle(
  action: string,
  subject: string,
  limit: number,
  seconds: number,
) {
  const key = digest(action + ":" + subject);
  const [row] = await prisma.$queryRaw<{ hits: number }[]>`
 INSERT INTO auth_throttles ("key",hits,expires)
 VALUES (${key},1,(CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + ${seconds} * interval '1 second')
 ON CONFLICT ("key") DO UPDATE SET
 hits=CASE WHEN auth_throttles.expires <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') THEN 1 ELSE auth_throttles.hits+1 END,
 expires=CASE WHEN auth_throttles.expires <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') THEN excluded.expires ELSE auth_throttles.expires END
 RETURNING hits`;
  if (row.hits === 1)
    await prisma.authThrottle.deleteMany({
      where: { expires: { lte: new Date() } },
    });
  return row.hits <= limit;
}

// Ends every session and voids every one-time link: reset, invitation and
// email change.
export async function revokeAll(tx: Prisma.TransactionClient, userId: string) {
  await tx.session.deleteMany({ where: { userId } });
  await tx.verificationToken.deleteMany({
    where: {
      identifier: {
        in: ["reset:", "invite:", "email:"].map((k) => k + userId),
      },
    },
  });
}
