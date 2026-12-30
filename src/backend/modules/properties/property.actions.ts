import { logActivity } from "../audit-logs/activity.service.ts";
import { activityChanges } from "../audit-logs/activity.values.ts";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  PropertyInput,
  PropertyUpdateInput,
} from "../../../shared/schemas/property.schema.ts";
import { AppError } from "../../errors/app-error.ts";
import { localDate } from "../../../shared/utils/date.ts";
import {
  billingColumns,
  profileColumns,
  saveRates,
} from "./property.profile.ts";
import {
  isUniqueViolation,
  type ContractActor,
  type Tx,
} from "../contracts/contract.common.ts";

export const audit = (
  tx: Tx,
  actor: ContractActor,
  action: string,
  id: string,
  metadata: Prisma.InputJsonObject,
) =>
  tx.auditLog.create({
    data: {
      userId: actor.userId,
      action,
      entity: "property",
      entityId: id,
      metadata: { propertyId: id, ...metadata },
    },
  });

// Everything that changes a property or its rooms takes the property lock
// first, then the rooms.
export async function lockProperty(tx: Tx, actor: ContractActor, id: string) {
  const [found] = await tx.$queryRaw<{ id: string }[]>`
 SELECT id FROM properties
 WHERE id = ${id} AND deleted_at IS NULL AND id = ANY(${[...actor.propertyIds]}::text[]) FOR UPDATE`;
  if (!found) throw new AppError("NOT_FOUND");
  return tx.property.findUniqueOrThrow({
    where: { id },
    include: { floors: { orderBy: { number: "asc" } } },
  });
}

const floorRows = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => ({
    number: from + index,
    name: `Floor ${from + index}`,
  }));

async function unique<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

// The creator owns the property, gets the owner role in it, and files it
// under their organization.
export const createProperty = (
  db: PrismaClient,
  { userId, organizationId }: { userId: string; organizationId: string | null },
  { billing, ...input }: PropertyInput,
  today = localDate(),
  source: "property" | "property.settings" | "property.import" = "property",
) =>
  unique(() =>
    db.$transaction(async (tx) => {
      // Every property belongs to an organization.
      if (!organizationId) throw new AppError("FORBIDDEN");
      // Rates and the due day are required for a new property.
      if (!billing) throw new AppError("INVALID_INPUT");
      const role = await tx.role.findUniqueOrThrow({
        where: { code: "owner" },
        select: { id: true },
      });
      const property = await tx.property.create({
        data: {
          ...profileColumns({ ...input, billing }),
          ...billingColumns(billing),
          code: input.code || undefined,
          ownerId: userId,
          organizationId,
          createdById: userId,
          floors: { create: floorRows(1, Number(input.floors)) },
          memberships: { create: { userId, roleId: role.id } },
        },
      });
      const rates = await saveRates(tx, property.id, billing, today);
      await logActivity(tx, {
        actorId: userId,
        action: source + ".create",
        organizationId: property.organizationId,
        propertyId: property.id,
        recordId: property.id,
        after: { ...property, ...rates.after },
      });
      await audit(
        tx,
        { userId, propertyIds: [property.id] },
        "property.create",
        property.id,
        { code: property.code, name: property.name },
      );
      return property.id;
    }),
  );

// mayBill: whether the actor may change rates, fees and payment details.
export const updateProperty = (
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  input: PropertyUpdateInput,
  mayBill = false,
  today = localDate(),
  source: "property" | "property.settings" | "property.import" = "property",
) =>
  unique(() =>
    db.$transaction(async (tx) => {
      const property = await lockProperty(tx, actor, id);
      if (property.archivedAt) throw new AppError("CONFLICT");
      const { billing } = input;
      if (billing && !mayBill) throw new AppError("FORBIDDEN");
      if (property.updatedAt.getTime() !== Date.parse(input.version))
        throw new AppError("CONFLICT");
      const wanted = Number(input.floors);
      const highest = property.floors.at(-1)?.number ?? 0;
      // Only empty floors can go.
      const used = await tx.room.count({
        where: { floor: { propertyId: id, number: { gt: wanted } } },
      });
      if (used) throw new AppError("CONFLICT");
      const { floors, ...previous } = property;
      await tx.floor.deleteMany({
        where: { propertyId: id, number: { gt: wanted } },
      });
      const added = floorRows(highest + 1, wanted);
      await tx.floor.createMany({
        data: added.map((floor) => ({
          ...floor,
          propertyId: id,
        })),
      });
      const updated = await tx.property.update({
        where: { id },
        data: {
          ...profileColumns(input),
          ...(billing ? billingColumns(billing) : {}),
          code: input.code,
        },
      });
      const rates = billing
        ? await saveRates(tx, id, billing, today)
        : undefined;
      const before = {
        ...previous,
        floors: floors.map((f) => f.number),
        ...rates?.before,
      };
      const after = {
        ...updated,
        floors: [
          ...floors.filter((f) => f.number <= wanted).map((f) => f.number),
          ...added.map((f) => f.number),
        ],
        ...rates?.after,
      };
      const changed = Object.keys(activityChanges("property", before, after));
      if (!changed.length) return;
      await logActivity(tx, {
        actorId: actor.userId,
        action: source + ".update",
        propertyId: property.id,
        organizationId: property.organizationId,
        recordId: property.id,
        before,
        after,
      });
      await audit(tx, actor, "property.update", id, { changed });
    }),
  );

// Nothing is deleted. Blocked while any room has an active or upcoming
// contract; new contracts wait for the same room locks.
export async function archiveProperty(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
) {
  await db.$transaction(async (tx) => {
    const property = await lockProperty(tx, actor, id);
    if (property.archivedAt) return;
    await tx.$queryRaw`
 SELECT r.id FROM rooms r JOIN floors f ON f.id = r.floor_id
 WHERE f.property_id = ${id} ORDER BY r.id FOR UPDATE OF r`;
    const contracts = await tx.contract.count({
      where: {
        status: { in: ["active", "scheduled"] },
        room: { floor: { propertyId: id } },
      },
    });
    if (contracts) throw new AppError("CONFLICT");
    const updated = await tx.property.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
    await logActivity(tx, {
      actorId: actor.userId,
      action: "property.archive",
      propertyId: property.id,
      organizationId: property.organizationId,
      recordId: property.id,
      before: { archivedAt: property.archivedAt },
      after: { archivedAt: updated.archivedAt },
    });
    await audit(tx, actor, "property.archive", id, { code: property.code });
  });
}

export async function restoreProperty(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
) {
  await db.$transaction(async (tx) => {
    const property = await lockProperty(tx, actor, id);
    if (!property.archivedAt) return;
    const updated = await tx.property.update({
      where: { id },
      data: { archivedAt: null },
    });
    await logActivity(tx, {
      actorId: actor.userId,
      action: "property.restore",
      propertyId: property.id,
      organizationId: property.organizationId,
      recordId: property.id,
      before: { archivedAt: property.archivedAt },
      after: { archivedAt: updated.archivedAt },
    });
    await audit(tx, actor, "property.restore", id, { code: property.code });
  });
}

// Retain the property and history. Revoke access in the same transaction.
export async function deleteProperty(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
) {
  await db.$transaction(async (tx) => {
    const property = await lockProperty(tx, actor, id);
    if (!property.archivedAt) throw new AppError("CONFLICT");
    const [rooms, meters] = await Promise.all([
      tx.room.count({
        where: {
          OR: [{ propertyId: id }, { floor: { propertyId: id } }],
        },
      }),
      tx.meter.count({ where: { propertyId: id } }),
    ]);
    if (rooms || meters) throw new AppError("CONFLICT");
    const updated = await tx.property.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await logActivity(tx, {
      actorId: actor.userId,
      action: "property.delete",
      propertyId: property.id,
      organizationId: property.organizationId,
      recordId: property.id,
      before: { deletedAt: property.deletedAt },
      after: { deletedAt: updated.deletedAt },
    });
    await tx.membership.deleteMany({ where: { propertyId: id } });
    await audit(tx, actor, "property.delete", id, {
      code: property.code,
      name: property.name,
    });
  });
}
