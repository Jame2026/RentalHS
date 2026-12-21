import { withTenant } from "@/shared/utils/room";
import { apiClient } from "@/frontend/lib/api-client";
import type { TenantAssignment } from "../types/tenant.types";
export async function changeTenant(
  row: TenantAssignment,
  tenant: string,
  demo: boolean,
) {
  if (!demo)
    await apiClient(
      "/api/v1/tenants/" + encodeURIComponent(row.id),
      { previous: row.tenant, tenant },
      "PATCH",
    );
  // Renaming a tenant keeps the day they move in.
  return withTenant(row, tenant, row.movesIn ?? undefined);
}
