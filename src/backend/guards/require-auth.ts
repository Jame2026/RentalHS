import { getAccountSession } from "../auth/session";
import { loadMemberships } from "../auth/memberships";
import type { Principal } from "../auth/roles";
import { application } from "../config/application";
import { prisma } from "../database/prisma";
import { AppError } from "../errors/app-error";

// Access comes from the signed-in user's current memberships, never the request.
export async function requireAuth(): Promise<Principal> {
  if (application.demo) throw new AppError("FORBIDDEN");
  const session = await getAccountSession();
  const userId = session?.user?.id;
  if (!userId) throw new AppError("UNAUTHENTICATED");
  return { userId, memberships: await loadMemberships(prisma, userId) };
}
