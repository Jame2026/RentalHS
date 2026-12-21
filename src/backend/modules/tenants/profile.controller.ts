import { tenantProfileSchema } from "@/shared/schemas/tenant-profile.schema";
import { maxPhotoBytes } from "@/shared/schemas/tenant-registration.schema";
import type { TenantProfile } from "@/shared/types/tenant-profile.types";
import type { Permission } from "@/shared/constants/permissions";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { noContent, readWithPhoto } from "../../lib/response";
import {
  tenantProfile,
  updateTenantProfile,
  type ProfileActor,
} from "./profile.repository";

type Context = { params: Promise<{ id: string }> };

async function profileActor(permission: Permission): Promise<ProfileActor> {
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, permission);
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return {
    userId: actor.userId,
    propertyIds,
    identityPropertyIds: permittedProperties(actor, "contracts:manage"),
  };
}

// Null in demo mode, where tenants live in the browser, and when the room has
// no tenant the caller may see.
export async function getTenantProfile(
  roomId: string,
): Promise<TenantProfile | null> {
  if (application.demo) return null;
  try {
    return await tenantProfile(
      prisma,
      await profileActor("tenants:read"),
      roomId,
    );
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")
    )
      return null;
    throw error;
  }
}

export function patchTenantProfile(request: Request, { params }: Context) {
  return handleRequest(async () => {
    const actor = await profileActor("tenants:update");
    const { data, photo } = await readWithPhoto(request, maxPhotoBytes);
    const result = tenantProfileSchema.safeParse(data);
    if (!result.success || Number.isNaN(Date.parse(result.data.version)))
      throw new AppError("INVALID_INPUT");
    await updateTenantProfile(
      prisma,
      actor,
      (await params).id,
      result.data,
      photo,
    );
    return noContent();
  });
}
