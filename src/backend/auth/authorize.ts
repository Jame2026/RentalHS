import { permissions, type Permission } from "./permissions";
import type { Principal } from "./roles";

export function authorize(
  actor: Principal,
  permission: Permission,
  propertyId: string,
) {
  const role = actor.memberships.get(propertyId);
  return role !== undefined && permissions[role].includes(permission);
}

// Property IDs where the actor holds the permission, in stable order.
export function permittedProperties(actor: Principal, permission: Permission) {
  return [...actor.memberships.keys()]
    .filter((propertyId) => authorize(actor, permission, propertyId))
    .sort((a, b) => a.localeCompare(b));
}
