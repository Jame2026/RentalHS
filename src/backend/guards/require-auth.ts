import { getAccountSession } from "../auth/session";
import { loadMemberships } from "../auth/memberships";
import { loadOrganizationId } from "../modules/organizations/organization.repository";
import type { Principal } from "../auth/roles";
import { application } from "../config/application";
import { prisma } from "../database/prisma";
import { AppError } from "../errors/app-error";
import { oncePerRequest } from "../server/request-context";

// Access comes from the signed-in user's current memberships, never the request.
export const requireAuth = oncePerRequest(async (): Promise<Principal> => {
  if (application.demo) throw new AppError("FORBIDDEN");
  const session = await getAccountSession();
  const userId = session?.user?.id;
  if (!userId) throw new AppError("UNAUTHENTICATED");
  const [organizationId, memberships] = await Promise.all([
    loadOrganizationId(prisma, userId),
    loadMemberships(prisma, userId),
  ]);
  return { userId, organizationId, memberships };
});
