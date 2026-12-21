import type { PrismaClient } from "@prisma/client";
import type { AssetQuery } from "../../../shared/schemas/asset.schema.ts";
import type { AssetRow } from "../../../shared/types/asset.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { asDate } from "../billing/billing.repository.ts";

const toDateString = (value: Date | null) => (value ? localDate(value) : null);

export async function listAssets(
  db: PrismaClient,
  propertyId: string,
  query: AssetQuery,
  today = localDate(),
): Promise<AssetRow[]> {
  const rows = await db.assetItem.findMany({
    where: {
      propertyId,
      deletedAt: null,
      ...(query.roomId ? { roomId: query.roomId } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.locationType ? { locationType: query.locationType } : {}),
      ...(query.condition ? { condition: query.condition } : {}),
      ...(query.trackingStatus ? { trackingStatus: query.trackingStatus } : {}),
      ...(query.assetTag
        ? { assetTag: { contains: query.assetTag, mode: "insensitive" } }
        : {}),
      ...(query.dueForService
        ? { nextServiceDate: { lte: asDate(today) } }
        : {}),
    },
    include: { room: { select: { unit: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  return rows.map((row) => ({
    id: row.id,
    propertyId: row.propertyId,
    roomId: row.roomId,
    roomUnit: row.room?.unit ?? null,
    assetTag: row.assetTag,
    serialNumber: row.serialNumber,
    name: row.name,
    category: row.category,
    trackingMode: row.trackingMode,
    brand: row.brand,
    model: row.model,
    locationType: row.locationType,
    locationDetail: row.locationDetail,
    quantity: row.quantity,
    condition: row.condition,
    trackingStatus: row.trackingStatus,
    currency: row.currency,
    purchaseDate: toDateString(row.purchaseDate),
    purchasePrice: row.purchasePrice?.toString() ?? null,
    replacementCost: row.replacementCost?.toString() ?? null,
    usefulLifeMonths: row.usefulLifeMonths,
    warrantyExpiryDate: toDateString(row.warrantyExpiryDate),
    supplierName: row.supplierName,
    receiptUrl: row.receiptUrl,
    serviceIntervalDays: row.serviceIntervalDays,
    lastServiceDate: toDateString(row.lastServiceDate),
    nextServiceDate: toDateString(row.nextServiceDate),
    photoUrls: Array.isArray(row.photoUrls) ? (row.photoUrls as string[]) : [],
    isTenantOwned: row.isTenantOwned,
    notes: row.notes,
    version: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function listAssetsForProperties(
  db: PrismaClient,
  propertyIds: readonly string[],
): Promise<AssetRow[]> {
  if (!propertyIds.length) return [];
  const rows = await Promise.all(
    propertyIds.map((propertyId) => listAssets(db, propertyId, {})),
  );
  return rows.flat();
}

export async function listAssetRoomOptions(
  db: PrismaClient,
  propertyIds: readonly string[],
) {
  if (!propertyIds.length) return [];
  const rooms = await db.room.findMany({
    where: {
      archivedAt: null,
      OR: [
        { propertyId: { in: [...propertyIds] } },
        { floor: { propertyId: { in: [...propertyIds] } } },
      ],
    },
    select: {
      id: true,
      unit: true,
      propertyId: true,
      floor: { select: { propertyId: true } },
    },
    orderBy: [{ unit: "asc" }],
  });
  return rooms.map((room) => ({
    id: room.id,
    unit: room.unit,
    propertyId: room.propertyId ?? room.floor.propertyId,
  }));
}
