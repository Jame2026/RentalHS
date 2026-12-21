import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import type {
  TenantPerson,
  UnassignedTenant,
} from "@/shared/types/tenant-profile.types";
import {
  maxPhotoBytes,
  tenantRegistrationSchema,
} from "@/shared/schemas/tenant-registration.schema";
import type { RegistrationRoom } from "@/shared/types/tenant-registration.types";
import { permittedProperties } from "../../auth/authorize";
import { getAccountSession } from "../../auth/session";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { requireScope } from "../../guards/require-permission";
import { readWithPhoto } from "../../lib/response";
import { sample } from "../dashboard/sample";
import { startDueRenewals } from "../contracts/contract.rollover";
import {
  findUnassigned,
  openPhoto,
  toPerson,
  unassignedTenants,
} from "./person.repository";
import { registerTenant, vacantRooms } from "./registration.repository";

export function postRegistration(request: Request) {
  return handleRequest(async () => {
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "tenants:update");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const { data, photo } = await readWithPhoto(request, maxPhotoBytes);
    const result = tenantRegistrationSchema.safeParse(data);
    if (!result.success) throw new AppError("INVALID_INPUT");
    const saved = await registerTenant(
      prisma,
      {
        userId: actor.userId,
        propertyIds,
        moneyPropertyIds: permittedProperties(actor, "payments:record"),
      },
      result.data,
      undefined,
      photo,
    );
    return Response.json(saved, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  });
}

// Vacant rooms the signed-in user may fill, with their meters.
export async function getRegistrationRooms(): Promise<RegistrationRoom[]> {
  if (application.demo)
    return sample.map(({ id, unit, rentMinor, currency }) => ({
      id,
      unit,
      rent: String(BigInt(rentMinor) / 100n),
      currency,
      property: "ផ្ទះជួល A",
      depositMonths: "1",
      electricity: { serial: unit + "-E", value: "1200", date: "2026-11-30" },
      water: null,
      canRecordMoney: true,
    }));
  if (!(await getAccountSession())) redirect(`/${await getLocale()}/login`);
  const actor = await requireAuth();
  const money = permittedProperties(actor, "payments:record");
  await startDueRenewals(prisma);
  const rooms = await vacantRooms(
    prisma,
    permittedProperties(actor, "tenants:update"),
  );
  return rooms.map(({ propertyId, ...room }) => ({
    ...room,
    canRecordMoney: money.includes(propertyId),
  }));
}

// Properties a tenant without a room can be saved in.
export async function getRegistrationProperties() {
  if (application.demo) return [];
  const propertyIds = permittedProperties(
    await requireAuth(),
    "tenants:update",
  );
  return prisma.property.findMany({
    where: { id: { in: propertyIds }, archivedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
  });
}

export async function getUnassignedTenants(): Promise<UnassignedTenant[]> {
  if (application.demo) return [];
  return unassignedTenants(
    prisma,
    permittedProperties(await requireAuth(), "tenants:read"),
  );
}

// Null when there is no such tenant, or they have a room by now.
export async function getUnassignedTenant(
  id: string,
): Promise<TenantPerson | null> {
  if (application.demo) return null;
  const tenant = await findUnassigned(
    prisma,
    permittedProperties(await requireAuth(), "tenants:update"),
    id,
  );
  return tenant && toPerson(tenant);
}

export function getTenantPhoto(
  _request: Request,
  { params }: { params: Promise<{ tenantId: string }> },
) {
  return handleRequest(async () => {
    const { bytes, type } = await openPhoto(
      prisma,
      await requireScope("tenants:read"),
      (await params).tenantId,
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
