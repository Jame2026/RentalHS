export const permissionCodes = [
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
// automation and see full ID numbers; staff see no financial figures.
export const rolePermissions: Record<PropertyRole, readonly Permission[]> = {
  owner: permissionCodes,
  manager: [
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
  staff: ["rooms:read", "tenants:read", "tenants:update"],
};

export function isPropertyRole(code: string): code is PropertyRole {
  return (propertyRoles as readonly string[]).includes(code);
}
