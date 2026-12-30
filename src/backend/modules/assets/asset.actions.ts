import { logActivity } from "../audit-logs/activity.service.ts";
import { activityChanges } from "../audit-logs/activity.values.ts";
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  allowedStatusTransitions,
  assetCategories,
  type AssetCreateInput,
  type AssetTransferInput,
  type AssetUpdateInput,
} from "../../../shared/schemas/asset.schema.ts";
import { choiceSchema } from "../../../shared/schemas/inventory-choices.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate } from "../billing/billing.repository.ts";
import { isUniqueViolation, type Tx } from "../contracts/contract.common.ts";

export type AssetActor = {
  userId: string;
  propertyIds: readonly string[];
};

const addDays = (dateStr: string, days: number) => {
  const d = asDate(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

const computeNextService = (
  lastServiceDate: string | null | undefined,
  intervalDays: number | null | undefined,
  explicitNext: string | null | undefined,
) => {
  if (explicitNext) return asDate(explicitNext);
  if (lastServiceDate && intervalDays)
    return addDays(lastServiceDate, intervalDays);
  return null;
};

async function unique<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

async function assertAssetOptions(
  tx: Tx,
  propertyId: string,
  category: string,
  creation?: AssetCreateInput,
) {
  const row = await tx.setting.findUnique({
    where: { key: "inventory-choices:" + propertyId },
    select: { value: true },
  });
  const choices = choiceSchema.parse(row?.value ?? { version: 0 });
  if (
    creation &&
    ((choices.trackingModes &&
      !choices.trackingModes.includes(creation.trackingMode)) ||
      (choices.conditions &&
        !choices.conditions.includes(creation.condition)) ||
      (creation.condition !== "LOST" &&
        choices.trackingStatuses &&
        !choices.trackingStatuses.includes(creation.trackingStatus)))
  )
    throw new AppError("INVALID_INPUT");
  if (!(choices.assetCategories ?? assetCategories).some((v) => v === category))
    throw new AppError("INVALID_INPUT");
}

async function assertRoomInProperty(
  tx: Tx,
  propertyId: string,
  roomId: string | null | undefined,
) {
  if (!roomId) return;
  const room = await tx.room.findFirst({
    where: {
      id: roomId,
      archivedAt: null,
      OR: [{ propertyId }, { floor: { propertyId } }],
    },
    select: { id: true },
  });
  if (!room) throw new AppError("INVALID_INPUT");
}

async function lockAsset(tx: Tx, actor: AssetActor, id: string) {
  const [found] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM asset_items
    WHERE id = ${id}
      AND deleted_at IS NULL
      AND property_id = ANY(${[...actor.propertyIds]}::text[])
    FOR UPDATE`;
  if (!found) throw new AppError("NOT_FOUND");
  return tx.assetItem.findUniqueOrThrow({ where: { id } });
}

const audit = (
  tx: Tx,
  actor: AssetActor,
  action: string,
  assetId: string,
  metadata: Prisma.InputJsonObject,
) =>
  tx.auditLog.create({
    data: {
      userId: actor.userId,
      action: "asset." + action,
      entity: "asset_item",
      entityId: assetId,
      metadata,
    },
  });

export const createAsset = (
  db: PrismaClient,
  actor: AssetActor,
  input: AssetCreateInput,
) =>
  unique(() =>
    db.$transaction(async (tx) => {
      if (!actor.propertyIds.includes(input.propertyId))
        throw new AppError("NOT_FOUND");
      const property = await tx.property.findUnique({
        where: { id: input.propertyId },
        select: { currency: true, archivedAt: true },
      });
      if (!property) throw new AppError("NOT_FOUND");
      if (property.archivedAt) throw new AppError("CONFLICT");
      await assertAssetOptions(tx, input.propertyId, input.category, input);
      await assertRoomInProperty(tx, input.propertyId, input.roomId);

      if (input.assetTag) {
        const dup = await tx.assetItem.count({
          where: {
            propertyId: input.propertyId,
            assetTag: input.assetTag,
            deletedAt: null,
          },
        });
        if (dup) throw new AppError("CONFLICT");
      }

      const item = await tx.assetItem.create({
        data: {
          propertyId: input.propertyId,
          roomId: input.locationType === "ROOM" ? input.roomId : null,
          assetTag: input.assetTag || null,
          serialNumber: input.serialNumber || null,
          name: input.name,
          category: input.category,
          trackingMode: input.trackingMode,
          brand: input.brand || null,
          model: input.model || null,
          locationType: input.locationType,
          locationDetail:
            input.locationType === "ROOM" ? null : input.locationDetail || null,
          quantity: input.trackingMode === "INDIVIDUAL" ? 1 : input.quantity,
          condition: input.condition,
          trackingStatus:
            input.condition === "LOST" ? "DISPOSED" : input.trackingStatus,
          currency: input.currency ?? property.currency,
          purchaseDate: input.purchaseDate ? asDate(input.purchaseDate) : null,
          purchasePrice: input.purchasePrice || null,
          replacementCost: input.replacementCost || null,
          usefulLifeMonths: input.usefulLifeMonths ?? null,
          warrantyExpiryDate: input.warrantyExpiryDate
            ? asDate(input.warrantyExpiryDate)
            : null,
          supplierName: input.supplierName || null,
          receiptUrl: input.receiptUrl || null,
          serviceIntervalDays: input.serviceIntervalDays ?? null,
          lastServiceDate: input.lastServiceDate
            ? asDate(input.lastServiceDate)
            : null,
          nextServiceDate: computeNextService(
            input.lastServiceDate,
            input.serviceIntervalDays,
            input.nextServiceDate,
          ),
          photoUrls: input.photoUrls,
          isTenantOwned: input.isTenantOwned,
          notes: input.notes || null,
          createdById: actor.userId,
        },
      });
      await logActivity(tx, {
        actorId: actor.userId,
        action: "asset.create",
        propertyId: item.propertyId,
        recordId: item.id,
        after: item,
      });
      await audit(tx, actor, "create", item.id, {
        propertyId: item.propertyId,
        name: item.name,
      });
      return { id: item.id };
    }),
  );

export const updateAsset = (
  db: PrismaClient,
  actor: AssetActor,
  id: string,
  input: AssetUpdateInput,
) =>
  unique(() =>
    db.$transaction(async (tx) => {
      const existing = await lockAsset(tx, actor, id);
      if (existing.updatedAt.getTime() !== Date.parse(input.version))
        throw new AppError("CONFLICT");
      if (existing.trackingStatus === "DISPOSED")
        throw new AppError("CONFLICT");
      if (
        input.trackingStatus !== existing.trackingStatus &&
        !allowedStatusTransitions[existing.trackingStatus].includes(
          input.trackingStatus,
        )
      )
        throw new AppError("CONFLICT");
      if (input.category !== existing.category)
        await assertAssetOptions(tx, existing.propertyId, input.category);
      await assertRoomInProperty(tx, existing.propertyId, input.roomId);

      if (input.assetTag && input.assetTag !== existing.assetTag) {
        const dup = await tx.assetItem.count({
          where: {
            propertyId: existing.propertyId,
            assetTag: input.assetTag,
            deletedAt: null,
            id: { not: id },
          },
        });
        if (dup) throw new AppError("CONFLICT");
      }

      const item = await tx.assetItem.update({
        where: { id },
        data: {
          roomId: input.locationType === "ROOM" ? input.roomId : null,
          assetTag: input.assetTag || null,
          serialNumber: input.serialNumber || null,
          name: input.name,
          category: input.category,
          trackingMode: input.trackingMode,
          brand: input.brand || null,
          model: input.model || null,
          locationType: input.locationType,
          locationDetail:
            input.locationType === "ROOM" ? null : input.locationDetail || null,
          quantity: input.trackingMode === "INDIVIDUAL" ? 1 : input.quantity,
          condition: input.condition,
          trackingStatus:
            input.condition === "LOST" ? "DISPOSED" : input.trackingStatus,
          ...(input.currency ? { currency: input.currency } : {}),
          purchaseDate: input.purchaseDate ? asDate(input.purchaseDate) : null,
          purchasePrice: input.purchasePrice || null,
          replacementCost: input.replacementCost || null,
          usefulLifeMonths: input.usefulLifeMonths ?? null,
          warrantyExpiryDate: input.warrantyExpiryDate
            ? asDate(input.warrantyExpiryDate)
            : null,
          supplierName: input.supplierName || null,
          receiptUrl: input.receiptUrl || null,
          serviceIntervalDays: input.serviceIntervalDays ?? null,
          lastServiceDate: input.lastServiceDate
            ? asDate(input.lastServiceDate)
            : null,
          nextServiceDate: computeNextService(
            input.lastServiceDate,
            input.serviceIntervalDays,
            input.nextServiceDate,
          ),
          photoUrls: input.photoUrls,
          isTenantOwned: input.isTenantOwned,
          notes: input.notes || null,
        },
      });
      if (!Object.keys(activityChanges("asset", existing, item)).length)
        return { id: item.id };
      await logActivity(tx, {
        actorId: actor.userId,
        action: "asset.update",
        propertyId: item.propertyId,
        recordId: item.id,
        before: existing,
        after: item,
      });
      await audit(tx, actor, "update", id, { propertyId: item.propertyId });
      return { id: item.id };
    }),
  );

export const softDeleteAsset = (
  db: PrismaClient,
  actor: AssetActor,
  id: string,
) =>
  db.$transaction(async (tx) => {
    const existing = await lockAsset(tx, actor, id);
    const [draftInspections, activeRepairs] = await Promise.all([
      tx.assetInspectionItem.count({
        where: {
          assetItemId: id,
          inspection: { status: "DRAFT" },
        },
      }),
      tx.assetMaintenanceLog.count({
        where: {
          assetItemId: id,
          status: { in: ["SCHEDULED", "IN_PROGRESS"] },
        },
      }),
    ]);
    if (draftInspections || activeRepairs) throw new AppError("CONFLICT");
    const deleted = await tx.assetItem.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await logActivity(tx, {
      actorId: actor.userId,
      action: "asset.delete",
      propertyId: existing.propertyId,
      recordId: existing.id,
      before: { deletedAt: existing.deletedAt },
      after: { deletedAt: deleted.deletedAt },
    });
    await audit(tx, actor, "delete", id, {
      propertyId: existing.propertyId,
      name: existing.name,
    });
    return { id };
  });

export const transferAsset = (
  db: PrismaClient,
  actor: AssetActor,
  id: string,
  input: AssetTransferInput,
) =>
  db.$transaction(async (tx) => {
    const existing = await lockAsset(tx, actor, id);
    if (existing.trackingStatus === "DISPOSED") throw new AppError("CONFLICT");
    if (input.quantityMoved > existing.quantity) throw new AppError("CONFLICT");
    if (existing.trackingMode === "INDIVIDUAL" && input.quantityMoved !== 1)
      throw new AppError("INVALID_INPUT");
    await assertRoomInProperty(tx, existing.propertyId, input.toRoomId);

    const toRoomId =
      input.toLocationType === "ROOM" ? (input.toRoomId ?? null) : null;
    const toLocationDetail =
      input.toLocationType === "ROOM" ? null : input.toLocationDetail || null;

    let updated;
    if (
      existing.trackingMode === "BULK" &&
      input.quantityMoved < existing.quantity
    ) {
      updated = await tx.assetItem.update({
        where: { id },
        data: { quantity: existing.quantity - input.quantityMoved },
      });
      const split = await tx.assetItem.create({
        data: {
          propertyId: existing.propertyId,
          roomId: toRoomId,
          serialNumber: null,
          name: existing.name,
          category: existing.category,
          trackingMode: "BULK",
          brand: existing.brand,
          model: existing.model,
          locationType: input.toLocationType,
          locationDetail: toLocationDetail,
          quantity: input.quantityMoved,
          condition: existing.condition,
          trackingStatus:
            input.toLocationType === "STORAGE" ? "IN_STORAGE" : "IN_USE",
          currency: existing.currency,
          purchaseDate: existing.purchaseDate,
          purchasePrice: existing.purchasePrice,
          replacementCost: existing.replacementCost,
          usefulLifeMonths: existing.usefulLifeMonths,
          warrantyExpiryDate: existing.warrantyExpiryDate,
          supplierName: existing.supplierName,
          receiptUrl: existing.receiptUrl,
          serviceIntervalDays: existing.serviceIntervalDays,
          photoUrls: existing.photoUrls ?? [],
          isTenantOwned: existing.isTenantOwned,
          notes: existing.notes,
          createdById: actor.userId,
        },
      });
      await logActivity(tx, {
        actorId: actor.userId,
        action: "asset.create",
        propertyId: split.propertyId,
        recordId: split.id,
        after: split,
      });
    } else {
      updated = await tx.assetItem.update({
        where: { id },
        data: {
          locationType: input.toLocationType,
          roomId: toRoomId,
          locationDetail: toLocationDetail,
          trackingStatus:
            input.reason === "REPAIR_OUT"
              ? "UNDER_REPAIR"
              : input.reason === "RETIRED"
                ? "DISPOSED"
                : input.toLocationType === "STORAGE"
                  ? "IN_STORAGE"
                  : "IN_USE",
        },
      });
    }

    const log = await tx.assetTransferLog.create({
      data: {
        assetItemId: id,
        quantityMoved: input.quantityMoved,
        fromLocationType: existing.locationType,
        toLocationType: input.toLocationType,
        fromRoomId: existing.roomId,
        toRoomId,
        fromLocationDetail: existing.locationDetail,
        toLocationDetail,
        reason: input.reason,
        notes: input.notes || null,
        movedById: actor.userId,
      },
    });
    if (Object.keys(activityChanges("asset", existing, updated)).length) {
      await logActivity(tx, {
        actorId: actor.userId,
        action: "asset.transfer",
        propertyId: existing.propertyId,
        recordId: existing.id,
        before: existing,
        after: updated,
      });
      await audit(tx, actor, "transfer", id, {
        propertyId: existing.propertyId,
        transferId: log.id,
        quantityMoved: input.quantityMoved,
      });
    }
    return { id, transferId: log.id };
  });
