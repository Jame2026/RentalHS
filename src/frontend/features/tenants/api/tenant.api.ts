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
  return { ...row, tenant };
}
