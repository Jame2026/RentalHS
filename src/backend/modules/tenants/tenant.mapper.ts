import type { TenantChange, TenantUpdate } from "./tenant.types.ts";
// Compare and update in one database statement so stale requests cannot replace a newer tenant.
export function toTenantUpdate(
  id: string,
  { previous, tenant }: TenantChange,
): TenantUpdate {
  return { where: { id, tenant: previous }, data: { tenant } };
}
