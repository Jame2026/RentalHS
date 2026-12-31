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

export function permittedProperties(actor: Principal, permission: Permission) {
  return [...actor.memberships.keys()]
    .filter((propertyId) => authorize(actor, permission, propertyId))
    .sort((a, b) => a.localeCompare(b));
}


export const contractMoneyProperties = (actor: Principal) =>
  permittedProperties(actor, "payments:record").filter((propertyId) =>
    authorize(actor, "contracts:manage", propertyId),
  );

export const mayCreateProperty = (actor: Principal) =>
  actor.ownsOrganization ||
  permittedProperties(actor, "properties:manage").length > 0;
