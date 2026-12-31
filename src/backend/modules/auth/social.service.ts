import type { Account, Profile } from "next-auth";
import { emailSchema } from "@/shared/schemas/auth.schema";
import { ownerPrisma } from "../../database/prisma";
import { logActivity } from "../audit-logs/activity.service";
import { throttle } from "./security";

type SocialAccount = Pick<Account, "provider" | "providerAccountId" | "type">;

export async function linkedUser({
  provider,
  providerAccountId,
}: SocialAccount) {
  const link = await ownerPrisma.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { userId: true, user: { select: { disabledAt: true } } },
  });
  return link && !link.user.disabledAt ? link.userId : null;
}

export function vouchedEmail(provider: string, profile: Profile | undefined) {
  const verified: unknown = profile?.email_verified;
  if (verified !== true && verified !== "true") return null;
  const email = emailSchema.safeParse(profile?.email);
  if (!email.success) return null;
  if (
    provider === "google" &&
    !email.data.endsWith("@gmail.com") &&
    typeof profile?.hd !== "string"
  )
    return null;
  return email.data;
}

export async function matchSocialAccount(
  account: SocialAccount,
  profile: Profile | undefined,
): Promise<string | null> {
  const { provider, providerAccountId, type } = account;
  if (!(await throttle("social", "global", 100, 60))) return null;
  const link = await ownerPrisma.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { id: true },
  });
  if (link) return linkedUser(account);
  const email = vouchedEmail(provider, profile);
  if (!email) return null;
  const user = await ownerPrisma.user.findFirst({
    where: { email, emailVerified: { not: null }, disabledAt: null },
    select: { id: true },
  });
  if (!user) return null;
  await ownerPrisma.$transaction(async (tx) => {
    const linked = await tx.account.createMany({
      data: [{ userId: user.id, type, provider, providerAccountId }],
      skipDuplicates: true,
    });
    if (!linked.count) return;
    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "account.link",
        entity: "user",
        entityId: user.id,
        metadata: { provider },
      },
    });
    await logActivity(tx, {
      actorId: user.id,
      action: "user.account.link",
      recordId: user.id,
    });
  });
  return linkedUser(account);
}
