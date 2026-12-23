import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { localDate } from "../utils/date.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";
import { ledgerPaymentMethods } from "./tenant-ledger.schema.ts";

export const inventoryPageSize = 25;
export const movementTypes = [
  "opening",
  "returned",
  "transfer",
  "purchase",
  "usage",
  "adjustment",
  "reversal",
] as const;
export type MovementType = (typeof movementTypes)[number];
export const adjustmentReasons = [
  "damaged",
  "lost",
  "count_correction",
] as const;

// Decimal strings, so no float touches a quantity or money. Khmer digits are
// accepted, and an empty optional value is an empty string.
const typed = (pattern: RegExp) =>
  z.string().trim().transform(fromKhmerNumber).pipe(z.string().regex(pattern));
const text = (max: number, min = 0) => z.string().trim().min(min).max(max);
const anyQuantity = typed(/^\d{1,9}(\.\d{1,3})?$/);
const quantity = anyQuantity.refine((value) => /[1-9]/.test(value));
const price = z.union([z.literal(""), typed(/^\d{1,9}(\.\d{1,4})?$/)]);
const pastDate = dateSchema.refine((value) => value <= localDate());
// Made once for each dialog, so a double click is one movement.
const requestKey = z.uuid();

export const thumbnailSchema = z
  .string()
  .max(48000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/);
export const transferSchema = z
  .strictObject({ requestKey, from: text(100), to: text(100, 1) })
  .refine((v) => v.from !== v.to);
export type TransferInput = z.infer<typeof transferSchema>;
const itemFields = {
  brand: text(100).optional(),
  subcategory: text(80).optional(),
  barcode: text(80).optional(),
  storageLocation: text(100).optional(),
  preferredSupplier: text(120).optional(),
  image: z.union([z.literal(""), thumbnailSchema]).optional(),
  name: text(150, 1),
  // An existing category, or the name of a new one.
  categoryId: z.string().trim(),
  newCategory: text(80),
  unit: text(20, 1),
  currency: z.enum(currencies),
  // Empty never marks the item as low.
  lowStockLevel: z.union([z.literal(""), anyQuantity]),
  notes: text(1000),
};
const oneCategory = (value: { categoryId: string; newCategory: string }) =>
  !value.categoryId !== !value.newCategory;
const categoryError = { path: ["categoryId"], message: "Choose a category" };

export const inventoryItemSchema = z
  .strictObject({
    propertyId: idSchema,
    ...itemFields,
    openingQuantity: anyQuantity.default("0"),
    openingUnitCost: price.default(""),
  })
  .refine(
    (v) => /[1-9]/.test(v.openingQuantity) === Boolean(v.openingUnitCost),
    { path: ["openingUnitCost"] },
  )
  .refine(oneCategory, categoryError);
export type InventoryItemInput = z.infer<typeof inventoryItemSchema>;

export const inventoryItemUpdateSchema = z
  .strictObject({
    ...itemFields,
    // The saved version the edit started from.
    version: z.iso.datetime(),
  })
  .refine(oneCategory, categoryError);
export type InventoryItemUpdate = z.infer<typeof inventoryItemUpdateSchema>;

export const purchaseSchema = z
  .strictObject({
    requestKey,
    quantity,
    // The price that was typed. The other one is calculated from it.
    priceBy: z.enum(["unit", "total"]),
    unitCost: price,
    totalCost: price,
    date: pastDate,
    supplier: text(120),
    method: z.enum(ledgerPaymentMethods),
    reference: text(64),
    notes: text(500),
  })
  .refine(
    ({ priceBy, unitCost, totalCost }) =>
      /[1-9]/.test(priceBy === "unit" ? unitCost : totalCost),
    { path: ["unitCost"], message: "Enter the cost" },
  );
export type PurchaseInput = z.infer<typeof purchaseSchema>;

export const usageSchema = z.strictObject({
  requestKey,
  roomId: idSchema,
  quantity,
  date: pastDate,
  purpose: text(200, 1),
});
export type UsageInput = z.infer<typeof usageSchema>;

export const adjustmentSchema = z.strictObject({
  requestKey,
  counted: anyQuantity,
  // The quantity shown while counting. A movement since then refuses the save.
  expected: anyQuantity,
  reason: z.enum(adjustmentReasons),
  notes: text(500),
});
export type AdjustmentInput = z.infer<typeof adjustmentSchema>;

export const reversalSchema = z.strictObject({
  requestKey,
  reason: text(200, 1),
});
export type ReversalInput = z.infer<typeof reversalSchema>;

const page = z.coerce.number().int().min(1).max(1_000_000).default(1);
const flag = z.literal("1").optional();
export const inventoryQuerySchema = z.strictObject({
  q: z.string().trim().max(80).default(""),
  category: idSchema.optional(),
  property: idSchema.optional(),
  low: flag,
  archived: flag,
  page,
});
export type InventoryQuery = z.infer<typeof inventoryQuerySchema>;

export const historyQuerySchema = z.strictObject({
  page,
  // Opens the page this movement is on.
  movement: idSchema.optional(),
});
export type HistoryQuery = z.infer<typeof historyQuerySchema>;
export const expenseQuerySchema = z.strictObject({ page });
