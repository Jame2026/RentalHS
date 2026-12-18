export const permissionCodes = [
  "rooms:read",
  "rooms:create",
  "tenants:update",
  "invoices:generate",
] as const;
export type Permission = (typeof permissionCodes)[number];
