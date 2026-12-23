import type { Prisma, PrismaClient } from "@prisma/client";
import {
  inventoryPageSize,
  type HistoryQuery,
  type InventoryQuery,
} from "../../../shared/schemas/inventory.schema.ts";
import type {
  InventoryDetail,
  InventoryRow,
  InventorySummary,
  MovementRow,
} from "../../../shared/types/inventory.types.ts";
import {
  compareQuantity,
  roundedAverage,
} from "../../../shared/utils/stock.ts";
import { dayOf } from "../billing/billing.repository.ts";

// Property IDs for each permission.
export type InventoryScope = {
  readable: readonly string[];
  usable: readonly string[];
  // Also sees what stock cost.
  managed: readonly string[];
  adjustable: readonly string[];
  expenses: readonly string[];
};

const itemInclude = {
  category: { select: { name: true } },
  property: { select: { name: true, archivedAt: true } },
  // One is enough to know the currency is fixed.
  movements: { take: 1, select: { id: true } },
} satisfies Prisma.InventoryItemInclude;
type Item = Prisma.InventoryItemGetPayload<{ include: typeof itemInclude }>;

function toRow(item: Item, scope: InventoryScope): InventoryRow {
  const costs = scope.managed.includes(item.propertyId);
  const open = !item.property.archivedAt;
  const quantity = item.quantity.toString();
  const level = item.lowStockLevel?.toString() ?? null;
  return {
    id: item.id,
    sku: "STK-" + String(item.skuNumber).padStart(5, "0"),
    brand: item.brand ?? "",
    subcategory: item.subcategory ?? "",
    storageLocation: item.storageLocation ?? "",
    preferredSupplier: costs ? (item.preferredSupplier ?? "") : "",
    barcode: item.barcode ?? "",
    image: item.image ?? "",
    name: item.name,
    category: item.category.name,
    categoryId: item.categoryId,
    property: item.property.name,
    propertyId: item.propertyId,
    unit: item.unit,
    currency: item.currency,
    quantity,
    lowStockLevel: level,
    low: level !== null && compareQuantity(quantity, level) <= 0,
    averageMinor: costs
      ? roundedAverage(item.averageCostMinor.toFixed(8)).toString()
      : null,
    valueMinor: costs ? item.valueMinor.toString() : null,
    notes: item.notes ?? "",
    archived: !!item.archivedAt,
    hasMovements: item.movements.length > 0,
    version: item.updatedAt.toISOString(),
    can: {
      use: open && !item.archivedAt && scope.usable.includes(item.propertyId),
      manage: open && costs,
      adjust:
        open && !item.archivedAt && scope.adjustable.includes(item.propertyId),
    },
  };
}

const activeIn = (propertyIds: readonly string[]) => ({
  propertyId: { in: [...propertyIds] },
  property: { archivedAt: null },
  archivedAt: null,
});

// Every active item, whatever the filters.
export async function inventorySummary(
  db: PrismaClient,
  scope: InventoryScope,
): Promise<InventorySummary> {
  const active = activeIn(scope.readable);
  const [items, low, values] = await Promise.all([
    db.inventoryItem.count({ where: active }),
    db.inventoryItem.count({
      where: {
        ...active,
        quantity: { lte: db.inventoryItem.fields.lowStockLevel },
      },
    }),
    db.inventoryItem.groupBy({
      by: ["currency"],
      where: activeIn(scope.managed),
      orderBy: { currency: "asc" },
      _sum: { valueMinor: true },
    }),
  ]);
  return {
    items,
    low,
    values: scope.managed.length
      ? values.map(({ currency, _sum }) => ({
          currency,
          totalMinor: (_sum.valueMinor ?? 0n).toString(),
        }))
      : null,
  };
}

export async function listInventory(
  db: PrismaClient,
  scope: InventoryScope,
  query: InventoryQuery,
) {
  const where: Prisma.InventoryItemWhereInput = {
    ...activeIn(
      query.property
        ? scope.readable.filter((id) => id === query.property)
        : scope.readable,
    ),
    archivedAt: query.archived ? { not: null } : null,
    ...(query.category ? { categoryId: query.category } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { barcode: { equals: query.q, mode: "insensitive" } },
            { brand: { contains: query.q, mode: "insensitive" } },
            ...(/^STK-\d{1,10}$/i.test(query.q) &&
            Number(query.q.slice(4)) <= 2147483647
              ? [{ skuNumber: Number(query.q.slice(4)) }]
              : []),
          ],
        }
      : {}),
    ...(query.low
      ? { quantity: { lte: db.inventoryItem.fields.lowStockLevel } }
      : {}),
  };
  const total = await db.inventoryItem.count({ where });
  const pages = Math.max(1, Math.ceil(total / inventoryPageSize));
  const page = Math.min(query.page, pages);
  const rows = await db.inventoryItem.findMany({
    where,
    include: itemInclude,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * inventoryPageSize,
    take: inventoryPageSize,
  });
  return {
    rows: rows.map((row) => toRow(row, scope)),
    page,
    limit: inventoryPageSize,
    total,
  };
}

export const listCategories = (db: PrismaClient) =>
  db.inventoryCategory.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

export const openProperties = (db: PrismaClient, ids: readonly string[]) =>
  db.property.findMany({
    where: { id: { in: [...ids] }, archivedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, currency: true },
  });

// Newest first. Null for an item outside the caller's properties.
export async function inventoryDetail(
  db: PrismaClient,
  scope: InventoryScope,
  id: string,
  query: HistoryQuery,
): Promise<InventoryDetail | null> {
  const item = await db.inventoryItem.findFirst({
    where: { id, propertyId: { in: [...scope.readable] } },
    include: itemInclude,
  });
  if (!item) return null;
  const where = { itemId: id };
  const [total, target, categories] = await Promise.all([
    db.stockMovement.count({ where }),
    query.movement
      ? db.stockMovement.findFirst({ where: { ...where, id: query.movement } })
      : null,
    listCategories(db),
  ]);
  const newer = target
    ? await db.stockMovement.count({
        where: { ...where, seq: { gt: target.seq } },
      })
    : 0;
  const pages = Math.max(1, Math.ceil(total / inventoryPageSize));
  const page = target
    ? Math.floor(newer / inventoryPageSize) + 1
    : Math.min(query.page, pages);
  const rows = await db.stockMovement.findMany({
    where,
    orderBy: { seq: "desc" },
    skip: (page - 1) * inventoryPageSize,
    take: inventoryPageSize,
    include: {
      room: { select: { id: true, unit: true } },
      createdBy: { select: { name: true, email: true } },
      reversal: { select: { id: true } },
      reversedMovement: { select: { type: true } },
    },
  });
  const row = toRow(item, scope);
  const costs = row.valueMinor !== null;
  return {
    ...row,
    page,
    limit: inventoryPageSize,
    total,
    highlighted: target?.id ?? null,
    categories,
    movements: rows.map((move): MovementRow => ({
      id: move.id,
      date: dayOf(move.movementDate),
      type: move.type,
      quantity: move.quantity.toString(),
      unitCost: costs ? move.unitCost.toString() : null,
      costMinor: costs ? move.totalCostMinor.toString() : null,
      room: move.room,
      hasExpense: !!move.expenseId && scope.expenses.includes(item.propertyId),
      reason: move.reason ?? "",
      notes: move.notes ?? "",
      user: move.createdBy?.name ?? move.createdBy?.email ?? "",
      balance: move.balanceQuantity.toString(),
      reversed: !!move.reversal,
      reversedType: move.reversedMovement?.type ?? null,
      canReverse:
        row.can.adjust &&
        !["returned", "transfer", "reversal"].includes(move.type) &&
        !move.reversal,
    })),
  };
}

// The rooms stock can be used in.
export const itemRooms = (db: PrismaClient, propertyId: string) =>
  db.room.findMany({
    where: { propertyId, archivedAt: null },
    orderBy: [{ floor: { number: "asc" } }, { unit: "asc" }],
    select: { id: true, unit: true },
  });
