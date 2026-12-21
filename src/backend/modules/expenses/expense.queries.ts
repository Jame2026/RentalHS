import type { PrismaClient } from "@prisma/client";
import { inventoryPageSize } from "../../../shared/schemas/inventory.schema.ts";
import type { ExpenseRow } from "../../../shared/types/inventory.types.ts";
import { dayOf } from "../billing/billing.repository.ts";
import { toMinor } from "../billing/billing.calculator.ts";

export async function listExpenses(
  db: PrismaClient,
  propertyIds: readonly string[],
  wanted: number,
) {
  const where = { propertyId: { in: [...propertyIds] } };
  const total = await db.expense.count({ where });
  const pages = Math.max(1, Math.ceil(total / inventoryPageSize));
  const page = Math.min(wanted, pages);
  const rows = await db.expense.findMany({
    where,
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * inventoryPageSize,
    take: inventoryPageSize,
    include: {
      property: { select: { name: true } },
      category: { select: { name: true } },
      movement: { select: { id: true, itemId: true } },
    },
  });
  return {
    page,
    limit: inventoryPageSize,
    total,
    rows: rows.map((row): ExpenseRow => ({
      id: row.id,
      date: dayOf(row.expenseDate),
      property: row.property.name,
      category: row.category.name,
      description: row.description,
      supplier: row.supplier ?? "",
      method: row.paymentMethod,
      reference: row.reference ?? "",
      amountMinor: toMinor(row.amount.toString(), row.currency).toString(),
      currency: row.currency,
      hasReceipt: !!row.receiptKey,
      voided: !!row.voidedAt,
      voidReason: row.voidReason ?? "",
      stock: row.movement && {
        itemId: row.movement.itemId,
        movementId: row.movement.id,
      },
    })),
  };
}

export const findReceipt = (
  db: PrismaClient,
  propertyIds: readonly string[],
  id: string,
) =>
  db.expense.findFirst({
    where: {
      id,
      propertyId: { in: [...propertyIds] },
      receiptKey: { not: null },
    },
    select: { receiptKey: true, receiptName: true, receiptType: true },
  });
