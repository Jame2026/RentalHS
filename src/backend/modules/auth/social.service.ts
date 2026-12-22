import type { Account, Profile } from "next-auth";
import { emailSchema } from "@/shared/schemas/auth.schema";
import { prisma } from "../../database/prisma";
import { throttle } from "./security";

type SocialAccount = Pick<Account, "provider" | "providerAccountId" | "type">;

/** The user already connected to this Google or Apple account. */
export async function linkedUser({
  provider,
  providerAccountId,
}: SocialAccount) {
  const link = await prisma.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { userId: true, user: { select: { disabledAt: true } } },
  });
  return link && !link.user.disabledAt ? link.userId : null;
}

/**
 * The address the provider vouches for, or null. Google confirms ownership
 * only for Gmail and for Workspace domains (hd); another address may have
 * changed hands since Google checked it.
 */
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

/**
 * Finds the active user for a Google or Apple sign-in. The first one connects
 * by verified email; later ones use the provider's ID. Never creates users:
 * accounts come from an administrator's invitation.
 */
export async function matchSocialAccount(
  account: SocialAccount,
  profile: Profile | undefined,
): Promise<string | null> {
  const { provider, providerAccountId, type } = account;
  if (!(await throttle("social", "global", 100, 60))) return null;
  const link = await prisma.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { id: true },
  });
  if (link) return linkedUser(account);
  const email = vouchedEmail(provider, profile);
  if (!email) return null;
  const user = await prisma.user.findFirst({
    where: { email, emailVerified: { not: null }, disabledAt: null },
    select: { id: true },
  });
  if (!user) return null;
  await prisma.$transaction([
    prisma.account.createMany({
      data: [{ userId: user.id, type, provider, providerAccountId }],
      skipDuplicates: true,
    }),
    prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "account.link",
        entity: "user",
        entityId: user.id,
        metadata: { provider },
      },
    }),
  ]);
  return linkedUser(account);
}
