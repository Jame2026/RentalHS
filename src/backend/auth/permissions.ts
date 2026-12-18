import type { Role } from "./roles";
import type { Permission } from "@/shared/constants/permissions";
export type { Permission } from "@/shared/constants/permissions";
export const permissions: Record<Role, readonly Permission[]> = {
  owner: ["rooms:read", "rooms:create", "tenants:update", "invoices:generate"],
};
