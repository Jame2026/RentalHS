import type { Role } from "./roles";
export type Permission =
  "rooms:read" | "rooms:create" | "tenants:update" | "invoices:generate";
export const permissions: Record<Role, readonly Permission[]> = {
  owner: ["rooms:read", "rooms:create", "tenants:update", "invoices:generate"],
};
