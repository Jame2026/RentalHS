import type { PrismaClient } from "@prisma/client";
import {
  galleryUrls,
  type RoomInput,
} from "../../../shared/schemas/room.schema.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { newContract } from "../../database/rentals.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate } from "../billing/billing.repository.ts";
import {
  isUniqueViolation,
  type ContractActor,
} from "../contracts/contract.common.ts";
import { lockProperty } from "../properties/property.actions.ts";

export async function createRoom(
  db: PrismaClient,
  actor: ContractActor,
  input: RoomInput,
) {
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
      const floor =
        property.floors.find((row) => row.number === Number(input.floor)) ??
        (input.floor === "0"
          ? await tx.floor.create({
              data: {
                propertyId: property.id,
                number: 0,
                name: "Ground floor",
              },
            })
          : null);
      const type = await tx.roomType.findUnique({
        where: { id: input.roomTypeId },
      });
      if (!floor || !type) throw new AppError("INVALID_INPUT");
      const room = await tx.room.create({
        data: {
          id: crypto.randomUUID(),
          createdBy: actor.userId,
          floorId: floor.id,
          maintenance: input.status === "maintenance",
          areaSqm: input.areaSqm || null,
          bedCount: Number(input.bedCount || 1),
          bathroomCount: Number(input.bathroomCount || 1),
          hasKitchen: input.hasKitchen,
          hasBalcony: input.hasBalcony,
          furnishingStatus: input.furnishingStatus,
          defaultDeposit: input.defaultDeposit ?? null,
          electricityRateOverride: input.electricityRateOverride || null,
          waterRateOverride: input.waterRateOverride || null,
          trashFeeOverride: input.trashFeeOverride || null,
          wifiFeeOverride: input.wifiFeeOverride || null,
          coverImageUrl: input.coverImageUrl || null,
          galleryImages: galleryUrls(input.galleryImages ?? ""),
          roomTypeId: type.id,
          unit: input.unit,
          capacity: Number(input.capacity),
          rent,
          currency: input.currency,
          notes: input.notes || null,
          meters: { create: meters },
          contracts: input.tenant
            ? {
                create: newContract(input.tenant, {
                  rent,
                  currency: input.currency,
                }),
              }
            : undefined,
        },
        select: { id: true },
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
    // The room number or a meter number is taken.
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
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
        maintenance: true,
        archivedAt: true,
        floor: {
          select: {
            propertyId: true,
            property: { select: { archivedAt: true } },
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
    await tx.room.update({ where: { id }, data: { maintenance } });
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        action: maintenance ? "room.maintenance.start" : "room.maintenance.end",
        entity: "room",
        entityId: id,
        metadata: { propertyId: room.floor.propertyId },
      },
    });
  });
}
