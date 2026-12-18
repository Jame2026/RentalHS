import { handleRequest } from "../../errors/error-handler";
import { readJson, noContent } from "../../lib/response";
import { requireTenantUpdate } from "./tenant.policy";
import { tenantRepository } from "./tenant.repository";
import { updateTenant } from "./tenant.service";
export function patchTenant(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handleRequest(async () => {
    await requireTenantUpdate();
    const { id } = await params;
    await updateTenant(tenantRepository, id, await readJson(request));
    return noContent();
  });
}
