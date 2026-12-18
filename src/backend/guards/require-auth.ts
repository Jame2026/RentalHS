import { getSession } from "../auth/session";
import type { Principal } from "../auth/roles";
import { application } from "../config/application";
import { AppError } from "../errors/app-error";
export async function requireAuth(): Promise<Principal> {
  if (!(await getSession())) throw new AppError("FORBIDDEN");
  return { role: "owner", propertyId: application.propertyId };
}
