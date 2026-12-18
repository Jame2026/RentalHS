import { getAccountSession } from "../auth/session";
import type { Principal } from "../auth/roles";
import { application } from "../config/application";
import { AppError } from "../errors/app-error";
export async function requireAuth(): Promise<Principal> {
  if (application.demo) throw new AppError("FORBIDDEN");
  const session = await getAccountSession();
  if (!session?.user?.id) throw new AppError("UNAUTHENTICATED");
  if (session.user.id !== application.ownerId) throw new AppError("FORBIDDEN");
  return { role: "owner", propertyId: application.propertyId };
}
