import { authorize } from "../auth/authorize";
import type { Permission } from "../auth/permissions";
import { AppError } from "../errors/app-error";
import { requireAuth } from "./require-auth";
export async function requirePermission(permission: Permission) {
  const actor = await requireAuth();
  if (!authorize(actor, permission)) throw new AppError("FORBIDDEN");
  return actor;
}
