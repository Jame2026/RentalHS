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

// Deposits, move-in money and price changes. Staff may take rent
// (payments:record) but do not manage contracts, so they are left out.
export const contractMoneyProperties = (actor: Principal) =>
  permittedProperties(actor, "payments:record").filter((propertyId) =>
    authorize(actor, "contracts:manage", propertyId),
  );

// An organization's owner can add its first property, before any membership
// exists. After that the owner role on a property grants the same.
export const mayCreateProperty = (actor: Principal) =>
  actor.ownsOrganization ||
  permittedProperties(actor, "properties:manage").length > 0;
