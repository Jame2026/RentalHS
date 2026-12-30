import { logActivity } from "../audit-logs/activity.service";
import type { PrismaClient } from "@prisma/client";
import type { TenantProfileInput } from "../../../shared/schemas/tenant-profile.schema.ts";
import type { TenantProfile } from "../../../shared/types/tenant-profile.types.ts";
import { maskId } from "../../../shared/utils/contract.ts";
import { AppError } from "../../errors/app-error.ts";
import { deleteFile } from "../../integrations/storage/private-files.ts";
import {
  inScope,
  lockContract,
  type Db,
} from "../contracts/contract.common.ts";
import { personChanges } from "./person.activity";
import { personColumns, storePhoto, toPerson } from "./person.repository.ts";

export type ProfileActor = {
  userId: string;
  propertyIds: readonly string[];
  // Where the caller may also see and change identity details.
  identityPropertyIds: readonly string[];
};

// The main tenant of the room's active contract. Tenant pages are addressed
// by room.
async function find(db: Db, actor: ProfileActor, roomId: string) {
  const contract = await db.contract.findFirst({
    where: { roomId, status: "active", ...inScope(actor.propertyIds) },
    select: {
      id: true,
      room: { select: { floor: { select: { propertyId: true } } } },
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
        take: 1,
        select: { tenant: true },
      },
    },
  });
  const tenant = contract?.tenants[0]?.tenant;
  if (!contract || !tenant) throw new AppError("NOT_FOUND");
  return {
    contractId: contract.id,
    propertyId: contract.room.floor.propertyId,
    tenant,
    identity: actor.identityPropertyIds.includes(
      contract.room.floor.propertyId,
    ),
  };
}

export async function tenantProfile(
  db: PrismaClient,
  actor: ProfileActor,
  roomId: string,
): Promise<TenantProfile> {
  const { contractId, tenant, identity } = await find(db, actor, roomId);
  const occupant = identity
    ? await db.contractOccupant.findFirst({
        where: { contractId, tenantId: tenant.id, movedOutOn: null },
      })
    : null;
  return {
    ...toPerson(tenant),
    ...(identity ? {} : { birthDate: "" }),
    identity: identity
      ? {
          contractId,
          idMasked: occupant?.idNumber ? maskId(occupant.idNumber) : null,
        }
      : null,
    version: tenant.updatedAt.toISOString(),
  };
}

export async function updateTenantProfile(
  db: PrismaClient,
  actor: ProfileActor,
  roomId: string,
  input: TenantProfileInput,
  photo: Uint8Array | null = null,
) {
  let stored: Awaited<ReturnType<typeof storePhoto>> | null = null;
  let replaced: string | null = null;
  try {
    await db.$transaction(async (tx) => {
      const { contractId } = await find(tx, actor, roomId);
      await lockContract(tx, actor, contractId);
      // Read again now that nobody else can change the contract.
      const { tenant, identity, propertyId } = await find(tx, actor, roomId);
      if (!identity && (input.birthDate || input.idNumber))
        throw new AppError("FORBIDDEN");
      const data = personColumns({
        ...input,
        // Hidden from this user, so it stays as it is.
        birthDate: identity
          ? input.birthDate
          : (tenant.birthDate?.toISOString().slice(0, 10) ?? ""),
      });
      const { count } = await tx.tenant.updateMany({
        where: { id: tenant.id, updatedAt: new Date(input.version) },
        data,
      });
      if (!count) throw new AppError("CONFLICT");
      if (photo) stored = await storePhoto(photo);
      if (stored || input.removePhoto) {
        replaced = tenant.photoKey;
        await tx.tenant.update({
          where: { id: tenant.id },
          data: stored ?? { photoKey: null, photoType: null },
        });
      }
      const identityChange =
        identity && input.idNumber
          ? await tx.contractOccupant.updateMany({
              where: {
                contractId,
                tenantId: tenant.id,
                movedOutOn: null,
                OR: [{ idNumber: null }, { idNumber: { not: input.idNumber } }],
              },
              data: { idNumber: input.idNumber },
            })
          : null;
      const changes = personChanges(tenant, data, !!stored || !!replaced);
      if (changes || identityChange?.count)
        await logActivity(tx, {
          actorId: actor.userId,
          action: "tenant.update",
          propertyId,
          recordId: tenant.id,
          before: changes?.before,
          after: {
            ...changes?.after,
            ...(identityChange?.count ? { identity: true } : {}),
          },
        });
    });
  } catch (error) {
    // Nothing refers to the new file, so do not leave it behind.
    if (stored) await deleteFile((stored as { photoKey: string }).photoKey);
    throw error;
  }
  if (replaced) await deleteFile(replaced);
}
