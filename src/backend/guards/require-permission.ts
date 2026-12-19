import { authorize, permittedProperties } from "../auth/authorize";
import type { Permission } from "../auth/permissions";
import { AppError } from "../errors/app-error";
import { requireAuth } from "./require-auth";

// For actions on a known property, such as creating a room there.
export async function requirePermission(
  permission: Permission,
  propertyId: string,
) {
  const actor = await requireAuth();
  if (!authorize(actor, permission, propertyId))
    throw new AppError("FORBIDDEN");
  return actor;
}

// For reads and record lookups: the properties a query may touch. A user who
// holds the permission nowhere is denied (403). Records outside the returned
// properties are treated as absent (404).
export async function requireScope(permission: Permission) {
  const propertyIds = permittedProperties(await requireAuth(), permission);
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return propertyIds;
}
