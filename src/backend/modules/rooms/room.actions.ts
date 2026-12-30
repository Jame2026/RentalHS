import { logActivity } from "../audit-logs/activity.service.ts";
import { activityChanges } from "../audit-logs/activity.values.ts";
import type { PrismaClient } from "@prisma/client";
import {
  galleryUrls,
  type RoomInput,
  type RoomUpdateInput,
} from "../../../shared/schemas/room.schema.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { newContract } from "../../database/rentals.ts";
import { recordRoomStatus } from "../../database/room-status.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate } from "../billing/billing.repository.ts";
import {
  noPhotos,
  removePhotos,
  storePhotos,
  type NewPhotos,
} from "./room.photos.ts";
import {
  isUniqueViolation,
  type ContractActor,
  type Tx,
} from "../contracts/contract.common.ts";
import { lockProperty } from "../properties/property.actions.ts";

// Undefined leaves a column as it is, or at its default in a new room.
const orNull = (value: string | undefined) =>
  value === undefined ? undefined : value || null;
const countOf = (value: string | undefined) =>
  value === undefined ? undefined : Number(value || 1);
const roomColumns = (input: RoomInput | Omit<RoomUpdateInput, "version">) => ({
  unit: input.unit,
  capacity: Number(input.capacity),
  rent: input.rent,
  currency: input.currency,
  notes: input.notes || null,
  maintenance:
    input.status === undefined ? undefined : input.status === "maintenance",
  areaSqm: orNull(input.areaSqm),
  bedCount: countOf(input.bedCount),
  bathroomCount: countOf(input.bathroomCount),
  hasKitchen: input.hasKitchen,
  hasBalcony: input.hasBalcony,
  furnishingStatus: input.furnishingStatus,
  defaultDeposit: input.defaultDeposit,
  electricityRateOverride: orNull(input.electricityRateOverride),
  waterRateOverride: orNull(input.waterRateOverride),
  trashFeeOverride: orNull(input.trashFeeOverride),
  wifiFeeOverride: orNull(input.wifiFeeOverride),
  coverImageUrl: orNull(input.coverImageUrl),
  galleryImages:
    input.galleryImages === undefined
      ? undefined
      : galleryUrls(input.galleryImages),
});

// The property's floor. The ground floor is added when first used.
async function floorFor(
  tx: Tx,
  property: { id: string; floors: { id: string; number: number }[] },
  number: string,
) {
  const floor =
    property.floors.find((row) => row.number === Number(number)) ??
    (number === "0"
      ? await tx.floor.create({
          data: { propertyId: property.id, number: 0, name: "Ground floor" },
        })
      : null);
  if (!floor) throw new AppError("INVALID_INPUT");
  return floor;
}

export async function createRoom(
  db: PrismaClient,
  actor: ContractActor,
  input: RoomInput,
  photos: NewPhotos = noPhotos,
) {
  const id = crypto.randomUUID();
  const stored: string[] = [];
  const rent = input.rent;
  const installedOn = asDate(input.lastMeterReadingDate || localDate());
  if (input.lastMeterReadingDate && input.lastMeterReadingDate > localDate())
    throw new AppError("INVALID_INPUT");
  const meters = (["electricity", "water"] as const)
    .map((utility) => ({
      utility,
      installedOn,
      readings:
        input.lastMeterReadingDate ||
        (utility === "water"
          ? input.lastWaterReading
          : input.lastElectricReading)
          ? {
              create: {
                readingDate: installedOn,
                value:
                  (utility === "water"
                    ? input.lastWaterReading
                    : input.lastElectricReading) || "0",
              },
            }
          : undefined,
      serial: utility === "water" ? input.waterMeter : input.electricityMeter,
    }))
    .filter(({ serial }) => serial);
  try {
    return await db.$transaction(async (tx) => {
      // The property lock keeps its floors and archive state still.
      const property = await lockProperty(tx, actor, input.propertyId);
      if (property.archivedAt) throw new AppError("CONFLICT");
      const floor = await floorFor(tx, property, input.floor);
      const type = await tx.roomType.findUnique({
        where: { id: input.roomTypeId },
      });
      if (!type) throw new AppError("INVALID_INPUT");
      const urls = await storePhotos(id, input, photos, [], stored);
      const room = await tx.room.create({
        data: {
          ...roomColumns(input),
          ...urls,
          id,
          createdBy: actor.userId,
          floorId: floor.id,
          roomTypeId: type.id,
          meters: { create: meters },
          contracts: input.tenant
            ? {
                create: newContract(
                  input.tenant,
                  { rent, currency: input.currency },
                  actor.userId,
                ),
              }
            : undefined,
        },
      });
      await logActivity(tx, {
        actorId: actor.userId,
        action: "room.create",
        propertyId: property.id,
        organizationId: property.organizationId,
        recordId: room.id,
        after: room,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.userId,
          action: "room.create",
          entity: "room",
          entityId: room.id,
          metadata: {
            propertyId: property.id,
            unit: input.unit,
            floor: floor.number,
            rent,
            currency: input.currency,
          },
        },
      });
      return room.id;
    });
  } catch (error) {
    // Nothing refers to the files, so do not leave them behind.
    await removePhotos(stored);
    // The room number or a meter number is taken.
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

// Locks the property, then the room, so no contract can start meanwhile.
async function lockRoom(tx: Tx, actor: ContractActor, id: string) {
  const [found] = await tx.$queryRaw<{ propertyId: string }[]>`
 SELECT f.property_id AS "propertyId" FROM rooms r JOIN floors f ON f.id = r.floor_id
 WHERE r.id = ${id} AND f.property_id = ANY(${[...actor.propertyIds]}::text[])`;
  if (!found) throw new AppError("NOT_FOUND");
  const property = await lockProperty(tx, actor, found.propertyId);
  await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${id} FOR UPDATE`;
  const room = await tx.room.findUnique({
    where: { id },
    include: {
      meters: { where: { removedOn: null } },
      contracts: {
        where: { status: { in: ["active", "scheduled"] } },
        take: 1,
        select: { id: true },
      },
    },
  });
  if (!room || room.archivedAt) throw new AppError("NOT_FOUND");
  if (property.archivedAt) throw new AppError("CONFLICT");
  return { property, room };
}

export async function updateRoom(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  { version, ...input }: RoomUpdateInput,
  photos: NewPhotos = noPhotos,
) {
  const stored: string[] = [];
  try {
    const dropped = await db.$transaction(async (tx) => {
      const { property, room } = await lockRoom(tx, actor, id);
      const { meters, contracts, ...previous } = room;
      if (room.updatedAt.getTime() !== Date.parse(version))
        throw new AppError("CONFLICT");
      if (
        contracts.length &&
        (input.currency !== room.currency || input.status === "maintenance")
      )
        throw new AppError("CONFLICT");
      const floor = await floorFor(tx, property, input.floor);
      const type = await tx.roomType.findUnique({
        where: { id: input.roomTypeId },
      });
      if (!type) throw new AppError("INVALID_INPUT");
      const before = [room.coverImageUrl ?? "", ...room.galleryImages];
      const urls = await storePhotos(
        id,
        {
          coverImageUrl: input.coverImageUrl ?? room.coverImageUrl ?? "",
          galleryImages: input.galleryImages ?? room.galleryImages.join("\n"),
        },
        photos,
        before,
        stored,
      );
      const data = {
        ...roomColumns(input),
        ...urls,
        floorId: floor.id,
        roomTypeId: type.id,
      };
      const oldMeters: Record<string, string | undefined> = {};
      const newMeters: Record<string, string> = {};
      for (const utility of ["electricity", "water"] as const) {
        const serial =
          utility === "water" ? input.waterMeter : input.electricityMeter;
        const meter = meters.find((row) => row.utility === utility);
        if ((meter?.serial ?? "") === serial) continue;
        // A meter has readings, so its number can be corrected but not removed.
        if (!serial) throw new AppError("INVALID_INPUT");
        if (meter)
          await tx.meter.update({ where: { id: meter.id }, data: { serial } });
        else
          await tx.meter.create({
            data: {
              roomId: id,
              utility,
              serial,
              installedOn: asDate(localDate()),
            },
          });
        oldMeters[utility + "Meter"] = meter?.serial;
        newMeters[utility + "Meter"] = serial;
      }
      const updated = await recordRoomStatus(tx, [id], actor.userId, () =>
        tx.room.update({ where: { id }, data }),
      );
      const from = { ...previous, ...oldMeters };
      const to = { ...updated, ...newMeters };
      const changed = Object.keys(activityChanges("room", from, to));
      if (!changed.length) return [];
      await logActivity(tx, {
        actorId: actor.userId,
        action: "room.update",
        propertyId: property.id,
        organizationId: property.organizationId,
        recordId: room.id,
        before: from,
        after: to,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.userId,
          action: "room.update",
          entity: "room",
          entityId: id,
          metadata: { propertyId: property.id, changed },
        },
      });
      const after = [urls.coverImageUrl, ...urls.galleryImages];
      return before.filter((url) => !after.includes(url));
    });
    await removePhotos(dropped);
  } catch (error) {
    await removePhotos(stored);
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

// A room with any history is hidden and its records stay. One that was never
// used is removed with its meters, so its number is free again.
export async function deleteRoom(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
) {
  const dropped = await db.$transaction(async (tx) => {
    const { property, room } = await lockRoom(tx, actor, id);
    const roomId = id;
    const equipment = await tx.assetItem.count({
      where: { roomId, deletedAt: null },
    });
    if (room.contracts.length || equipment) throw new AppError("CONFLICT");
    const history = await Promise.all([
      tx.contract.count({ where: { roomId } }),
      tx.maintenanceRequest.count({ where: { roomId } }),
      tx.stockMovement.count({ where: { roomId } }),
      tx.assetItem.count({ where: { roomId } }),
      tx.assetInspection.count({ where: { roomId } }),
      tx.assetTransferLog.count({
        where: { OR: [{ fromRoomId: id }, { toRoomId: id }] },
      }),
    ]);
    const kept = history.some((count) => count > 0);
    const archivedAt = new Date();
    if (kept) await tx.room.update({ where: { id }, data: { archivedAt } });
    else {
      await tx.meterReading.deleteMany({ where: { meter: { roomId } } });
      await tx.meter.deleteMany({ where: { roomId } });
      await tx.room.delete({ where: { id } });
    }
    await logActivity(tx, {
      actorId: actor.userId,
      action: kept ? "room.archive" : "room.delete",
      propertyId: property.id,
      organizationId: property.organizationId,
      recordId: room.id,
      before: kept
        ? { archivedAt: room.archivedAt }
        : { unit: room.unit, rent: room.rent, currency: room.currency },
      after: kept ? { archivedAt } : undefined,
    });
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        action: "room.delete",
        entity: "room",
        entityId: id,
        metadata: { propertyId: property.id, unit: room.unit, kept },
      },
    });
    return kept ? [] : [room.coverImageUrl ?? "", ...room.galleryImages];
  });
  await removePhotos(dropped);
}

// Allowed only while the room has no active or upcoming contract. Contracts are
// created under the same room lock, so the two cannot cross.
export async function setMaintenance(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  maintenance: boolean,
) {
  await db.$transaction(async (tx) => {
    const [found] = await tx.$queryRaw<{ id: string }[]>`
 SELECT r.id FROM rooms r JOIN floors f ON f.id = r.floor_id
 WHERE r.id = ${id} AND f.property_id = ANY(${[...actor.propertyIds]}::text[])
 FOR UPDATE OF r`;
    if (!found) throw new AppError("NOT_FOUND");
    const room = await tx.room.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        maintenance: true,
        archivedAt: true,
        floor: {
          select: {
            propertyId: true,
            property: { select: { archivedAt: true, organizationId: true } },
          },
        },
        contracts: {
          where: { status: { in: ["active", "scheduled"] } },
          take: 1,
          select: { id: true },
        },
      },
    });
    if (
      room.contracts.length ||
      room.archivedAt ||
      room.floor.property.archivedAt
    )
      throw new AppError("CONFLICT");
    if (room.maintenance === maintenance) return;
    const updated = await recordRoomStatus(tx, [id], actor.userId, () =>
      tx.room.update({ where: { id }, data: { maintenance } }),
    );
    const action = updated.maintenance
      ? "room.maintenance.start"
      : "room.maintenance.end";
    await logActivity(tx, {
      actorId: actor.userId,
      action,
      propertyId: room.floor.propertyId,
      organizationId: room.floor.property.organizationId,
      recordId: room.id,
      before: { maintenance: room.maintenance },
      after: { maintenance: updated.maintenance },
    });
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        action,
        entity: "room",
        entityId: id,
        metadata: { propertyId: room.floor.propertyId },
      },
    });
  });
}
