import { logActivity } from "../audit-logs/activity.service.ts";
import type {
  InventoryItem,
  Prisma,
  PrismaClient,
  StockMovement,
} from "@prisma/client";
import type {
  AdjustmentInput,
  InventoryItemInput,
  InventoryItemUpdate,
  MovementType,
  PurchaseInput,
  ReversalInput,
  UsageInput,
  TransferInput,
} from "../../../shared/schemas/inventory.schema.ts";
import type { InventoryActionResult } from "../../../shared/types/inventory.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import {
  averageToUnit,
  compareQuantity,
  costAtAverage,
  minorToDecimal,
  plainQuantity,
  purchaseTotal,
  subtractQuantity,
  typedTotal,
  unitFromTotal,
} from "../../../shared/utils/stock.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  deleteFile,
  saveFile,
} from "../../integrations/storage/private-files.ts";
import { asDate } from "../billing/billing.repository.ts";
import { isUniqueViolation, type Tx } from "../contracts/contract.common.ts";
import { detectType, safeFileName } from "../contracts/contract.documents.ts";

export type InventoryActor = {
  userId: string;
  propertyIds: readonly string[];
};
export type Receipt = { name: string; bytes: Uint8Array };

// The expense category of every stock purchase. Created with the first one.
const expenseCategory = "Inventory";
// Keeps every total inside a 64-bit integer.
const maxTotalMinor = 10n ** 14n;

// A name that is already used, or a request saved at the same moment.
async function unique<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

// Locks the item, so its movements happen one after another.
async function lockItem(tx: Tx, actor: InventoryActor, id: string) {
  const [found] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM inventory_items
    WHERE id = ${id} AND property_id = ANY(${[...actor.propertyIds]}::text[])
    FOR UPDATE`;
  if (!found) throw new AppError("NOT_FOUND");
  return tx.inventoryItem.findUniqueOrThrow({
    where: { id },
    include: { property: { select: { archivedAt: true } } },
  });
}

// The chosen category, or the one with the new name in any letter case.
async function categoryOf(
  tx: Tx,
  input: { categoryId: string; newCategory: string },
) {
  if (input.categoryId) {
    const found = await tx.inventoryCategory.count({
      where: { id: input.categoryId },
    });
    if (!found) throw new AppError("INVALID_INPUT");
    return input.categoryId;
  }
  await tx.inventoryCategory.createMany({
    data: [{ name: input.newCategory }],
    skipDuplicates: true,
  });
  const category = await tx.inventoryCategory.findFirstOrThrow({
    where: { name: { equals: input.newCategory, mode: "insensitive" } },
  });
  return category.id;
}

function catalog(input: InventoryItemInput | InventoryItemUpdate) {
  const optional = (value?: string) => (value === "" ? null : value);
  return {
    brand: optional(input.brand),
    subcategory: optional(input.subcategory),
    barcode: optional(input.barcode),
    storageLocation: optional(input.storageLocation),
    preferredSupplier: optional(input.preferredSupplier),
    image: optional(input.image),
  };
}

export const createItem = (
  db: PrismaClient,
  actor: InventoryActor,
  input: InventoryItemInput,
): Promise<InventoryActionResult> =>
  unique(() =>
    db.$transaction(async (tx) => {
      if (!actor.propertyIds.includes(input.propertyId))
        throw new AppError("NOT_FOUND");
      const property = await tx.property.findUniqueOrThrow({
        where: { id: input.propertyId },
        select: { archivedAt: true },
      });
      if (property.archivedAt) throw new AppError("CONFLICT");
      const item = await tx.inventoryItem.create({
        data: {
          ...catalog(input),
          propertyId: input.propertyId,
          categoryId: await categoryOf(tx, input),
          name: input.name,
          unit: input.unit,
          currency: input.currency,
          lowStockLevel: input.lowStockLevel || null,
          notes: input.notes || null,
          createdById: actor.userId,
        },
      });
      let movementId: string | null = null;
      if (input.openingQuantity && /[1-9]/.test(input.openingQuantity)) {
        const total = purchaseTotal(
          input.openingQuantity,
          input.openingUnitCost,
          item.currency,
        );
        if (total > maxTotalMinor) throw new AppError("INVALID_INPUT");
        const opening = await tx.stockMovement.create({
          data: {
            itemId: item.id,
            type: "opening",
            quantity: input.openingQuantity,
            unitCost: input.openingUnitCost,
            totalCostMinor: total,
            movementDate: asDate(localDate()),
            requestKey: crypto.randomUUID(),
            createdById: actor.userId,
          },
        });
        movementId = opening.id;
      }
      await logActivity(tx, {
        actorId: actor.userId,
        propertyId: item.propertyId,
        action: "inventory.item.create",
        recordId: item.id,
        after: { currency: item.currency, openingStock: !!movementId },
        messageValues: { currency: item.currency },
      });
      return { itemId: item.id, movementId, duplicate: false };
    }),
  );

export const updateItem = (
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  input: InventoryItemUpdate,
): Promise<InventoryActionResult> =>
  unique(() =>
    db.$transaction(async (tx) => {
      const item = await lockItem(tx, actor, id);
      if (
        item.archivedAt ||
        item.updatedAt.getTime() !== Date.parse(input.version)
      )
        throw new AppError("CONFLICT");
      if (
        input.currency !== item.currency &&
        (await tx.stockMovement.count({ where: { itemId: id } }))
      )
        throw new AppError("CONFLICT");
      if (
        input.storageLocation !== undefined &&
        (input.storageLocation || null) !== item.storageLocation &&
        !item.quantity.isZero()
      )
        throw new AppError("CONFLICT");
      const next = {
        ...catalog(input),
        name: input.name,
        categoryId: await categoryOf(tx, input),
        unit: input.unit,
        currency: input.currency,
        lowStockLevel: input.lowStockLevel
          ? plainQuantity(input.lowStockLevel)
          : null,
        notes: input.notes || null,
      };
      const saved = {
        ...item,
        lowStockLevel: item.lowStockLevel?.toString() ?? null,
      };
      const changed = (Object.keys(next) as (keyof typeof next)[]).filter(
        (key) => next[key] !== undefined && next[key] !== saved[key],
      );
      if (changed.length) {
        await tx.inventoryItem.update({ where: { id }, data: next });
        await logActivity(tx, {
          actorId: actor.userId,
          action: "inventory.item.update",
          propertyId: item.propertyId,
          recordId: id,
          after: Object.fromEntries(changed.map((key) => [key, true])),
          messageValues: { count: changed.length },
        });
      }
      return { itemId: id, movementId: null, duplicate: false };
    }),
  );

// Only without stock. Nothing is deleted, and repeating it changes nothing.
export const setArchived = (
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  archived: boolean,
): Promise<InventoryActionResult> =>
  unique(() =>
    db.$transaction(async (tx) => {
      const item = await lockItem(tx, actor, id);
      const result = { itemId: id, movementId: null, duplicate: false };
      if (!!item.archivedAt === archived) return { ...result, duplicate: true };
      if (archived && !item.quantity.isZero()) throw new AppError("CONFLICT");
      await tx.inventoryItem.update({
        where: { id },
        data: { archivedAt: archived ? new Date() : null },
      });
      await logActivity(tx, {
        actorId: actor.userId,
        action: archived ? "inventory.item.archive" : "inventory.item.restore",
        propertyId: item.propertyId,
        recordId: id,
        before: { archived: !archived },
        after: { archived },
      });
      return result;
    }),
  );

type Movement = Pick<
  Prisma.StockMovementUncheckedCreateInput,
  | "quantity"
  | "unitCost"
  | "totalCostMinor"
  | "roomId"
  | "expenseId"
  | "reversedMovementId"
  | "reason"
  | "notes"
> & { date: string };

const stockOf = (item: InventoryItem) => ({
  quantity: item.quantity.toFixed(3),
  averageMinor: item.averageCostMinor.toFixed(8),
  valueMinor: item.valueMinor,
});

// One movement and everything that belongs to it, or nothing at all. The same
// request again returns the first result; a request key reused for something
// else is refused.
const move = (
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  type: MovementType,
  requestKey: string,
  same: (saved: StockMovement) => boolean,
  build: (tx: Tx, item: InventoryItem) => Promise<Movement>,
  after?: (tx: Tx) => Promise<unknown>,
): Promise<InventoryActionResult> =>
  unique(() =>
    db.$transaction(async (tx) => {
      const item = await lockItem(tx, actor, id);
      const saved = await tx.stockMovement.findUnique({
        where: { requestKey },
      });
      if (saved) {
        if (saved.itemId !== id || saved.type !== type || !same(saved))
          throw new AppError("CONFLICT");
        return { itemId: id, movementId: saved.id, duplicate: true };
      }
      if (item.archivedAt || item.property.archivedAt)
        throw new AppError("CONFLICT");
      const { date, ...data } = await build(tx, item);
      const movement = await tx.stockMovement.create({
        data: {
          ...data,
          itemId: id,
          type,
          movementDate: asDate(date),
          requestKey,
          createdById: actor.userId,
        },
      });
      await after?.(tx);
      await logActivity(tx, {
        actorId: actor.userId,
        action: "inventory.stock." + type,
        propertyId: item.propertyId,
        recordId: movement.id,
        before: { quantity: item.quantity.toString() },
        after: {
          itemId: id,
          quantity: movement.balanceQuantity.toString(),
          ...(type === "transfer" ? { storageLocation: true } : {}),
        },
        messageValues: {
          currency: item.currency,
          amountMinor: movement.totalCostMinor,
        },
      });
      return { itemId: id, movementId: movement.id, duplicate: false };
    }),
  );

const sameQuantity =
  (sign: "" | "-", quantity: string) => (saved: StockMovement) =>
    saved.quantity.equals(sign + quantity);

// Stock comes in with exactly one expense, saved together.
export async function buyStock(
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  input: PurchaseInput,
  receipt: Receipt | null = null,
) {
  const { quantity } = input;
  const type = receipt && detectType(receipt.bytes);
  if (receipt && !type) throw new AppError("INVALID_INPUT");
  let key: string | null = null;
  try {
    return await move(
      db,
      actor,
      id,
      "purchase",
      input.requestKey,
      sameQuantity("", quantity),
      async (tx, item) => {
        const { currency } = item;
        const total =
          input.priceBy === "unit"
            ? purchaseTotal(quantity, input.unitCost, currency)
            : typedTotal(input.totalCost, currency);
        if (!total || total <= 0n || total > maxTotalMinor)
          throw new AppError("INVALID_INPUT");
        const unitCost =
          input.priceBy === "unit"
            ? input.unitCost
            : unitFromTotal(quantity, total, currency);
        await tx.expenseCategory.createMany({
          data: [{ name: expenseCategory }],
          skipDuplicates: true,
        });
        const category = await tx.expenseCategory.findUniqueOrThrow({
          where: { name: expenseCategory },
        });
        if (receipt) key = await saveFile("receipts", receipt.bytes);
        const expense = await tx.expense.create({
          data: {
            propertyId: item.propertyId,
            categoryId: category.id,
            description: `${item.name} × ${plainQuantity(quantity)} ${item.unit}`,
            amount: minorToDecimal(total, currency),
            currency,
            expenseDate: asDate(input.date),
            supplier: input.supplier || null,
            paymentMethod: input.method,
            reference: input.reference || null,
            receiptKey: key,
            receiptName:
              receipt && type
                ? safeFileName(receipt.name, type.extension)
                : null,
            receiptType: type?.type ?? null,
            createdById: actor.userId,
          },
        });
        await logActivity(tx, {
          actorId: actor.userId,
          action: "expense.create",
          propertyId: item.propertyId,
          recordId: expense.id,
          after: {
            amount: expense.amount,
            currency,
            expenseDate: expense.expenseDate,
          },
          messageValues: { currency, amountMinor: total },
        });
        return {
          quantity,
          unitCost,
          totalCostMinor: total,
          date: input.date,
          expenseId: expense.id,
          notes: input.notes || null,
        };
      },
    );
  } catch (error) {
    // Nothing refers to the file, so do not leave it behind.
    if (key) await deleteFile(key);
    throw error;
  }
}

// Stock goes out at the average cost. The expense was recorded at purchase, so
// there is none here.
export const useStock = (
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  input: UsageInput,
) =>
  move(
    db,
    actor,
    id,
    "usage",
    input.requestKey,
    sameQuantity("-", input.quantity),
    async (tx, item) => {
      const room = await tx.room.count({
        where: {
          id: input.roomId,
          propertyId: item.propertyId,
          archivedAt: null,
        },
      });
      if (!room) throw new AppError("INVALID_INPUT");
      const stock = stockOf(item);
      if (compareQuantity(input.quantity, stock.quantity) > 0)
        throw new AppError("CONFLICT");
      return {
        quantity: "-" + input.quantity,
        unitCost: averageToUnit(stock.averageMinor, item.currency),
        totalCostMinor: -costAtAverage(input.quantity, stock, true),
        date: input.date,
        roomId: input.roomId,
        reason: input.purpose,
      };
    },
  );

// Sets the stock to what was counted. Extra stock is valued at the average.
export const adjustStock = (
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  input: AdjustmentInput,
) =>
  move(
    db,
    actor,
    id,
    "adjustment",
    input.requestKey,
    (saved) => saved.balanceQuantity.equals(input.counted),
    async (_tx, item) => {
      const stock = stockOf(item);
      if (compareQuantity(input.expected, stock.quantity) !== 0)
        throw new AppError("CONFLICT");
      const change = subtractQuantity(input.counted, stock.quantity);
      const more = !change.startsWith("-");
      // Damaged or lost stock can only be less than before.
      if (change === "0" || (more && input.reason !== "count_correction"))
        throw new AppError("INVALID_INPUT");
      const cost = costAtAverage(change.replace("-", ""), stock, !more);
      return {
        quantity: change,
        unitCost: averageToUnit(stock.averageMinor, item.currency),
        totalCostMinor: more ? cost : -cost,
        date: localDate(),
        reason: input.reason,
        notes: input.notes || null,
      };
    },
  );

export const transferStock = (
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  input: TransferInput,
) =>
  move(
    db,
    actor,
    id,
    "transfer",
    input.requestKey,
    (saved) =>
      saved.reason === input.to && saved.notes === (input.from || null),
    async (tx, item) => {
      if ((item.storageLocation ?? "") !== input.from || item.quantity.isZero())
        throw new AppError("CONFLICT");
      await tx.inventoryItem.update({
        where: { id },
        data: { storageLocation: input.to },
      });
      return {
        date: localDate(),
        quantity: "0",
        unitCost: "0",
        totalCostMinor: 0n,
        reason: input.to,
        notes: input.from || null,
      };
    },
  );

// Undoes one movement at its own cost. Reversing a purchase voids its expense.
export function reverseMovement(
  db: PrismaClient,
  actor: InventoryActor,
  id: string,
  movementId: string,
  input: ReversalInput,
  returning = false,
) {
  let expenseId: string | null = null;
  return move(
    db,
    actor,
    id,
    returning ? "returned" : "reversal",
    input.requestKey,
    (saved) => saved.reversedMovementId === movementId,
    async (tx, item) => {
      const original = await tx.stockMovement.findFirst({
        where: { id: movementId, itemId: id },
        include: { reversal: { select: { id: true } } },
      });
      if (!original) throw new AppError("NOT_FOUND");
      const quantity = item.quantity.minus(original.quantity);
      const value = item.valueMinor - original.totalCostMinor;
      // Later movements already used this stock or its value, so they have to
      // be reversed first.
      if (
        ["transfer", "returned", "reversal"].includes(original.type) ||
        (returning && original.type !== "usage") ||
        original.reversal ||
        quantity.isNegative() ||
        value < 0n ||
        (quantity.isZero() && value !== 0n)
      )
        throw new AppError("CONFLICT");
      expenseId = original.expenseId;
      return {
        roomId: returning ? original.roomId : null,
        quantity: original.quantity.negated(),
        unitCost: original.unitCost,
        totalCostMinor: -original.totalCostMinor,
        date: localDate(),
        reversedMovementId: movementId,
        reason: input.reason,
      };
    },
    async (tx) => {
      if (expenseId) {
        const expense = await tx.expense.update({
          where: { id: expenseId },
          data: {
            voidedAt: new Date(),
            voidedById: actor.userId,
            voidReason: input.reason,
          },
        });
        await logActivity(tx, {
          actorId: actor.userId,
          action: "expense.void",
          propertyId: expense.propertyId,
          recordId: expense.id,
          before: { voided: false },
          after: { voided: true },
          messageValues: { currency: expense.currency },
        });
      }
    },
  );
}
