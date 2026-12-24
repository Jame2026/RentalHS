import { requireAuth } from "../../guards/require-auth";
import {
  tenantAssignmentSchema,
  tenantRemovalSchema,
} from "@/shared/schemas/tenant.schema";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { readJson, noContent } from "../../lib/response";
import { requireScope } from "../../guards/require-permission";
import { sample } from "../dashboard/sample";
import { rentals } from "../rooms/room.repository";
import { requireRoomAccess } from "./tenant.policy";
import { tenantRepository } from "./tenant.repository";
import { updateTenant } from "./tenant.service";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "no-store" };

export function listTenants() {
  return handleRequest(async () => {
    const rows = application.demo
      ? sample
      : await rentals.list(await requireScope("tenants:read"));
    return Response.json(
      rows.filter((row) => row.tenant),
      { headers },
    );
  });
}

export function getTenant(_request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    const row = application.demo
      ? sample.find((r) => r.id === id)
      : (await requireRoomAccess("tenants:read", id)).room;
    if (!row?.tenant) throw new AppError("NOT_FOUND");
    return Response.json(row, { headers });
  });
}

export function patchTenant(request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    const { userId } = await requireAuth();
    const { propertyIds } = await requireRoomAccess("tenants:update", id);
    await updateTenant(
      tenantRepository(propertyIds, userId),
      id,
      await readJson(request),
    );
    return noContent();
  });
}

export function createTenant(request: Request) {
  return handleRequest(async () => {
    const { userId } = await requireAuth();
    const propertyIds = await requireScope("tenants:update");
    const result = tenantAssignmentSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    const { id, tenant } = result.data;
    if (!(await rentals.find(id, propertyIds))) throw new AppError("NOT_FOUND");
    await updateTenant(tenantRepository(propertyIds, userId), id, {
      previous: "",
      tenant,
    });
    return Response.json({ id, tenant }, { status: 201, headers });
  });
}

export function removeTenant(request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    const { userId } = await requireAuth();
    const { propertyIds } = await requireRoomAccess("tenants:update", id);
    const result = tenantRemovalSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    await updateTenant(tenantRepository(propertyIds, userId), id, {
      previous: result.data.previous,
      tenant: "",
    });
    return noContent();
  });
}
