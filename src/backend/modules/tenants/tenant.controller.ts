import {
  tenantAssignmentSchema,
  tenantRemovalSchema,
} from "@/shared/schemas/tenant.schema";
import { AppError } from "../../errors/app-error";
import { loadRentals } from "../dashboard";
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

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "no-store" };

export function listTenants() {
  return handleRequest(async () => {
    const rows = await loadRentals();
    return Response.json(
      rows.filter((row) => row.tenant),
      { headers },
    );
  });
}

export function getTenant(_request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    const row = (await loadRentals()).find((r) => r.id === id && r.tenant);
    if (!row) throw new AppError("NOT_FOUND");
    return Response.json(row, { headers });
  });
}

export function createTenant(request: Request) {
  return handleRequest(async () => {
    await requireTenantUpdate();
    const result = tenantAssignmentSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    const { id, tenant } = result.data;
    await updateTenant(tenantRepository, id, { previous: "", tenant });
    return Response.json({ id, tenant }, { status: 201, headers });
  });
}

export function removeTenant(request: Request, { params }: Context) {
  return handleRequest(async () => {
    await requireTenantUpdate();
    const result = tenantRemovalSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    await updateTenant(tenantRepository, (await params).id, {
      previous: result.data.previous,
      tenant: "",
    });
    return noContent();
  });
}
