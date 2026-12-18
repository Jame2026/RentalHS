import type { TenantChange, TenantUpdate } from "./tenant.types.ts";
// The repository checks the previous name while holding the room lock.
export function toTenantUpdate(
  id: string,
  { previous, tenant }: TenantChange,
): TenantUpdate {
  return { where: { id, tenant: previous }, data: { tenant } };
}
