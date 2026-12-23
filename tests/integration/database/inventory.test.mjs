import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import {
  transferStock,
  adjustStock,
  buyStock,
  createItem,
  reverseMovement,
  setArchived,
  useStock,
} from "../../../src/backend/modules/inventory/inventory.actions.ts";
import {
  inventoryDetail,
  inventorySummary,
  listInventory,
} from "../../../src/backend/modules/inventory/inventory.queries.ts";

const actor = { userId: "default-owner", propertyIds: ["default"] };
const outsider = { userId: "default-owner", propertyIds: ["other"] };
const scope = {
  readable: ["default"],
  usable: ["default"],
  managed: ["default"],
  adjustable: ["default"],
  expenses: ["default"],
};
const date = "2026-12-10";

let seq = 0;
const key = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const rejects = (promise, code) =>
  assert.rejects(promise, (error) => error.code === code, code);

async function makeRoom(db, unit) {
  return db.room.create({
    data: { unit, rent: 100, floorId: "default-floor" },
  });
}

test("inventory moving average, usage, expenses, reversal, concurrency and triggers", () =>
  withTestDatabase(
    async (db) => {
      const room = await makeRoom(db, "INV-101");

      // 1. Create item starting at 0 stock with low stock level = 5
      const created = await createItem(db, actor, {
        propertyId: "default",
        name: "Test Supply A",
        categoryId: "",
        newCategory: "Test Category",
        unit: "pcs",
        currency: "USD",
        lowStockLevel: "5",
        notes: "",
      });
      const itemId = created.itemId;

      // Item with null low stock level is never marked low
      const noLevel = await createItem(db, actor, {
        propertyId: "default",
        name: "Test Supply B",
        categoryId: "",
        newCategory: "Test Category",
        unit: "pcs",
        currency: "USD",
        lowStockLevel: "",
        notes: "",
      });

      let summary = await inventorySummary(db, scope);
      assert.equal(summary.items, 2);
      assert.equal(summary.low, 1);

      // Archive succeeds at 0 stock and restore brings it back
      await setArchived(db, actor, noLevel.itemId, true);
      summary = await inventorySummary(db, scope);
      assert.equal(summary.items, 1);
      await setArchived(db, actor, noLevel.itemId, false);

      // 2. First purchase: 10 @ $1.00 = $10.00 (creates exactly 1 expense)
      const buyKey1 = key();
      const buy1 = await buyStock(db, actor, itemId, {
        requestKey: buyKey1,
        quantity: "10",
        priceBy: "unit",
        unitCost: "1",
        totalCost: "",
        date,
        supplier: "Vendor A",
        method: "cash",
        reference: "REF-1",
        notes: "",
      });
      assert.equal(buy1.duplicate, false);

      // Duplicate submission with same requestKey returns existing movement without new expense
      const buy1Dup = await buyStock(db, actor, itemId, {
        requestKey: buyKey1,
        quantity: "10",
        priceBy: "unit",
        unitCost: "1",
        totalCost: "",
        date,
        supplier: "Vendor A",
        method: "cash",
        reference: "REF-1",
        notes: "",
      });
      assert.equal(buy1Dup.duplicate, true);
      assert.equal(buy1Dup.movementId, buy1.movementId);
      assert.equal(await db.expense.count(), 1);

      // 3. Second purchase: 10 @ $2.00 = $20.00 -> 20 @ $1.50 avg = $30.00
      await buyStock(db, actor, itemId, {
        requestKey: key(),
        quantity: "10",
        priceBy: "total",
        unitCost: "",
        totalCost: "20",
        date,
        supplier: "Vendor B",
        method: "aba",
        reference: "",
        notes: "",
      });
      assert.equal(await db.expense.count(), 2);

      let detail = await inventoryDetail(db, scope, itemId, { page: 1 });
      assert.equal(detail.quantity, "20");
      assert.equal(detail.valueMinor, "3000");
      assert.equal(detail.averageMinor, "150");
      assert.equal(detail.low, false);

      // Archive is blocked while stock > 0
      await rejects(setArchived(db, actor, itemId, true), "CONFLICT");

      // 4. Usage takes stock out at average cost ($1.50) and creates NO expense
      const use1 = await useStock(db, actor, itemId, {
        requestKey: key(),
        roomId: room.id,
        quantity: "4",
        date,
        purpose: "Install in room",
      });
      assert.ok(use1.movementId);
      assert.equal(await db.expense.count(), 2);

      detail = await inventoryDetail(db, scope, itemId, { page: 1 });
      assert.equal(detail.quantity, "16");
      assert.equal(detail.valueMinor, "2400");
      assert.equal(detail.averageMinor, "150");

      // 5. Stock never goes below 0
      await rejects(
        useStock(db, actor, itemId, {
          requestKey: key(),
          roomId: room.id,
          quantity: "17",
          date,
          purpose: "Too much",
        }),
        "CONFLICT",
      );

      // 6. Simultaneous usage: only one of two 10-unit requests succeeds
      const results = await Promise.allSettled([
        useStock(db, actor, itemId, {
          requestKey: key(),
          roomId: room.id,
          quantity: "10",
          date,
          purpose: "Race A",
        }),
        useStock(db, actor, itemId, {
          requestKey: key(),
          roomId: room.id,
          quantity: "10",
          date,
          purpose: "Race B",
        }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(results.filter((r) => r.status === "rejected").length, 1);

      // Remaining stock is 6 @ $1.50 = $9.00
      detail = await inventoryDetail(db, scope, itemId, { page: 1 });
      assert.equal(detail.quantity, "6");
      assert.equal(detail.valueMinor, "900");

      // 7. Reversing purchase while later movements consumed it is blocked
      await rejects(
        reverseMovement(db, actor, itemId, buy1.movementId, {
          requestKey: key(),
          reason: "Cannot go negative",
        }),
        "CONFLICT",
      );

      // 8. Unauthorized outsider cannot access or modify the item
      assert.equal(
        await inventoryDetail(
          db,
          {
            readable: ["other"],
            usable: ["other"],
            managed: ["other"],
            adjustable: ["other"],
            expenses: ["other"],
          },
          itemId,
          { page: 1 },
        ),
        null,
      );
      await rejects(
        useStock(db, outsider, itemId, {
          requestKey: key(),
          roomId: room.id,
          quantity: "1",
          date,
          purpose: "Outsider",
        }),
        "NOT_FOUND",
      );

      // 9. Database triggers prevent editing stock_movements or linked expenses
      await assert.rejects(
        () =>
          db.$executeRaw`UPDATE stock_movements SET reason = 'tampered' WHERE id = ${use1.movementId}`,
      );
      const linked = await db.stockMovement.findUniqueOrThrow({
        where: { id: buy1.movementId },
      });
      await assert.rejects(() =>
        db.expense.update({
          where: { id: linked.expenseId },
          data: { amount: "99.00" },
        }),
      );
      await assert.rejects(() =>
        db.expense.delete({ where: { id: linked.expenseId } }),
      );

      // 10. Count adjustment down to 0 sets stock value to 0
      await adjustStock(db, actor, itemId, {
        requestKey: key(),
        counted: "0",
        expected: "6",
        reason: "count_correction",
        notes: "Empty shelf",
      });
      detail = await inventoryDetail(db, scope, itemId, { page: 1 });
      assert.equal(detail.quantity, "0");
      assert.equal(detail.valueMinor, "0");
      assert.equal(detail.low, true);

      // Reversing a fresh purchase voids its linked expense
      const buyVoid = await buyStock(db, actor, itemId, {
        requestKey: key(),
        quantity: "2",
        priceBy: "unit",
        unitCost: "3",
        totalCost: "",
        date,
        supplier: "Vendor C",
        method: "cash",
        reference: "",
        notes: "",
      });
      await reverseMovement(db, actor, itemId, buyVoid.movementId, {
        requestKey: key(),
        reason: "Wrong item",
      });
      const voidedMove = await db.stockMovement.findUniqueOrThrow({
        where: { id: buyVoid.movementId },
      });
      const voidedExpense = await db.expense.findUniqueOrThrow({
        where: { id: voidedMove.expenseId },
      });
      assert.ok(voidedExpense.voidedAt);
      assert.equal(voidedExpense.voidReason, "Wrong item");

      // List query works without per-row errors
      const list = await listInventory(db, scope, {
        q: "Test",
        page: 1,
      });
      assert.equal(list.total, 2);
      const expenses = await db.expense.count();
      const opened = await createItem(db, actor, {
        propertyId: "default",
        name: "Charger",
        newCategory: "Electrical",
        categoryId: "",
        unit: "Piece",
        currency: "USD",
        openingQuantity: "3",
        openingUnitCost: "1.25",
        storageLocation: "A",
        barcode: "123",
      });
      const id = opened.itemId;
      const info = await inventoryDetail(db, scope, id, { page: 1 });
      assert.match(info.sku, /^STK-\d{5,}$/);
      assert.equal(info.valueMinor, "375");
      assert.equal(info.averageMinor, "125");
      assert.equal(info.movements[0].type, "opening");
      const transfer = { requestKey: key(), from: "A", to: "B" };
      await rejects(transferStock(db, outsider, id, transfer), "NOT_FOUND");
      await transferStock(db, actor, id, transfer);
      assert.ok((await transferStock(db, actor, id, transfer)).duplicate);
      const usage = await useStock(db, actor, id, {
        requestKey: key(),
        date,
        quantity: "2",
        roomId: room.id,
        purpose: "Loan",
      });
      await reverseMovement(
        db,
        actor,
        id,
        usage.movementId,
        { requestKey: key(), reason: "Unused" },
        true,
      );
      await rejects(
        reverseMovement(
          db,
          actor,
          id,
          usage.movementId,
          { requestKey: key(), reason: "Duplicate" },
          true,
        ),
        "CONFLICT",
      );
      const final = await inventoryDetail(db, scope, id, { page: 1 });
      assert.equal(final.storageLocation, "B");
      assert.equal(final.quantity, "3");
      assert.equal(final.valueMinor, "375");
      assert.equal(await db.expense.count(), expenses);
    },
    async (db) => {
      const item = await createItem(db, actor, {
        propertyId: "default",
        newCategory: "Electrical",
        categoryId: "",
        name: "Upgrade check",
        unit: "Piece",
        currency: "USD",
        openingQuantity: "1",
        openingUnitCost: "2",
      });
      const row = await inventoryDetail(db, scope, item.itemId, { page: 1 });
      assert.equal(row.valueMinor, "200");
      assert.match(row.sku, /^STK-\d{5,}$/);
    },
  ));
