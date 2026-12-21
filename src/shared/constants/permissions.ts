export const permissionCodes = [
  "properties:read",
  "properties:update",
  "properties:manage",
  "rooms:read",
  "rooms:create",
  "tenants:read",
  "tenants:update",
  "invoices:read",
  "invoices:generate",
  "penalties:apply",
  "billing:configure",
  "payments:record",
  "contracts:read",
  "contracts:manage",
  "identity:read",
] as const;
export type Permission = (typeof permissionCodes)[number];

export const propertyRoles = ["owner", "manager", "staff"] as const;
export type PropertyRole = (typeof propertyRoles)[number];

// Proposed access matrix from docs/SECURITY.md. Each role applies only within the
// properties where the user holds a membership. Only owners change billing
// automation, see full ID numbers, and create or archive properties; staff see
// no financial figures beyond a room's listed price.
export const rolePermissions: Record<PropertyRole, readonly Permission[]> = {
  owner: permissionCodes,
  manager: [
    "properties:read",
    "properties:update",
    "rooms:read",
    "rooms:create",
    "tenants:read",
    "tenants:update",
    "invoices:read",
    "invoices:generate",
    "penalties:apply",
    "payments:record",
    "contracts:read",
    "contracts:manage",
  ],
  staff: ["properties:read", "rooms:read", "tenants:read", "tenants:update"],
};

export function isPropertyRole(code: string): code is PropertyRole {
  return (propertyRoles as readonly string[]).includes(code);
}
