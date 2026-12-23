import type { MovementType } from "../schemas/inventory.schema.ts";
import type { Currency } from "./currency.types.ts";

// Costs are null for users who may not see them.
export type InventoryRow = {
  sku: string;
  brand: string;
  subcategory: string;
  storageLocation: string;
  preferredSupplier: string;
  barcode: string;
  image: string;
  id: string;
  name: string;
  category: string;
  categoryId: string;
  property: string;
  propertyId: string;
  unit: string;
  currency: Currency;
  quantity: string;
  lowStockLevel: string | null;
  low: boolean;
  // Rounded to the smallest unit, for display only.
  averageMinor: string | null;
  valueMinor: string | null;
  notes: string;
  archived: boolean;
  // The currency is fixed after the first movement.
  hasMovements: boolean;
  version: string;
  can: { use: boolean; manage: boolean; adjust: boolean };
};
export type InventorySummary = {
  items: number;
  low: number;
  // One total for each currency. Never added together.
  values: { currency: Currency; totalMinor: string }[] | null;
};
export type InventoryList = {
  suggestions?: Pick<
    InventoryRow,
    "propertyId" | "storageLocation" | "preferredSupplier"
  >[];
  rows: InventoryRow[];
  page: number;
  limit: number;
  total: number;
  summary: InventorySummary;
  properties: { id: string; name: string }[];
  // Where the user may add items.
  managed: { id: string; name: string; currency: Currency }[];
  categories: { id: string; name: string }[];
  canSeeExpenses: boolean;
  demo: boolean;
};
export type MovementRow = {
  id: string;
  date: string;
  type: MovementType;
  quantity: string;
  unitCost: string | null;
  costMinor: string | null;
  room: { id: string; unit: string } | null;
  // Whether a purchase has an expense the user may open.
  hasExpense: boolean;
  reason: string;
  notes: string;
  user: string;
  balance: string;
  reversed: boolean;
  // For a reversal, the type it undid.
  reversedType: MovementType | null;
  canReverse: boolean;
};
export type InventoryDetail = InventoryRow & {
  movements: MovementRow[];
  page: number;
  limit: number;
  total: number;
  highlighted: string | null;
  categories: { id: string; name: string }[];
};
export type InventoryActionResult = {
  itemId: string;
  movementId: string | null;
  // The same request was already saved.
  duplicate: boolean;
};
export type ExpenseRow = {
  id: string;
  date: string;
  property: string;
  category: string;
  description: string;
  supplier: string;
  method: string | null;
  reference: string;
  amountMinor: string;
  currency: Currency;
  hasReceipt: boolean;
  voided: boolean;
  voidReason: string;
  // Set when a stock purchase controls the expense.
  stock: { itemId: string; movementId: string } | null;
};
export type ExpenseList = {
  rows: ExpenseRow[];
  page: number;
  limit: number;
  total: number;
  demo: boolean;
};
