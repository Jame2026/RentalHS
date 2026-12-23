import { permittedProperties } from "../auth/authorize";
import type { Permission } from "../auth/permissions";
import { AppError } from "../errors/app-error";
import { requireAuth } from "./require-auth";

// For reads and record lookups: the properties a query may touch. A user who
// holds the permission nowhere is denied (403). Records outside the returned
// properties are treated as absent (404).
export async function requireScope(permission: Permission) {
  const propertyIds = permittedProperties(await requireAuth(), permission);
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return propertyIds;
}
