import { requirePermission } from "../../guards/require-permission";
import { requirePropertyAccess } from "../../guards/require-property-access";
import { application } from "../../config/application";
export async function requireTenantUpdate() {
  const actor = await requirePermission("tenants:update");
  requirePropertyAccess(actor, application.propertyId);
}
