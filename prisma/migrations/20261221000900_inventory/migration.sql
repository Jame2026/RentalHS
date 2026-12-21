-- Consumable stock for each property. Every change is a movement that is never
-- edited or deleted; the item row holds the running totals.

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('purchase', 'usage', 'adjustment', 'reversal');

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN "supplier" TEXT,
ADD COLUMN "payment_method" "PaymentMethod",
ADD COLUMN "reference" TEXT,
ADD COLUMN "receipt_key" TEXT,
ADD COLUMN "receipt_name" TEXT,
ADD COLUMN "receipt_type" TEXT,
ADD COLUMN "created_by" TEXT,
ADD COLUMN "voided_at" TIMESTAMP(3),
ADD COLUMN "voided_by" TEXT,
ADD COLUMN "void_reason" TEXT;

-- CreateTable
CREATE TABLE "inventory_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_items" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "currency" "Currency" NOT NULL,
    "low_stock_level" DECIMAL(14,3),
    "notes" TEXT,
    "archived_at" TIMESTAMP(3),
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "value_minor" BIGINT NOT NULL DEFAULT 0,
    "average_cost_minor" DECIMAL(24,8) NOT NULL DEFAULT 0,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inventory_items_stock_check" CHECK ("quantity" >= 0 AND "value_minor" >= 0 AND ("quantity" > 0 OR "value_minor" = 0)),
    CONSTRAINT "inventory_items_level_check" CHECK ("low_stock_level" >= 0),
    CONSTRAINT "inventory_items_archive_check" CHECK ("archived_at" IS NULL OR "quantity" = 0)
);

CREATE TABLE "stock_movements" (
    "id" TEXT NOT NULL,
    "seq" BIGSERIAL NOT NULL,
    "item_id" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit_cost" DECIMAL(18,6) NOT NULL,
    "total_cost_minor" BIGINT NOT NULL,
    "movement_date" DATE NOT NULL,
    "room_id" TEXT,
    "expense_id" TEXT,
    "reversed_movement_id" TEXT,
    "reason" TEXT,
    "notes" TEXT,
    "balance_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "balance_value_minor" BIGINT NOT NULL DEFAULT 0,
    "request_key" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stock_movements_shape_check" CHECK (
      "quantity" <> 0 AND "unit_cost" >= 0 AND CASE "type"
        WHEN 'purchase' THEN "quantity" > 0 AND "total_cost_minor" > 0 AND "expense_id" IS NOT NULL
        WHEN 'usage' THEN "quantity" < 0 AND "total_cost_minor" <= 0 AND "room_id" IS NOT NULL
        WHEN 'adjustment' THEN "reason" IS NOT NULL
        ELSE "reversed_movement_id" IS NOT NULL AND "reason" IS NOT NULL
      END
    )
);

-- CreateIndex
CREATE UNIQUE INDEX "inventory_categories_name_key" ON "inventory_categories"("name");
CREATE UNIQUE INDEX "inventory_categories_name_any_case" ON "inventory_categories"(lower("name"));
CREATE INDEX "inventory_items_property_id_name_idx" ON "inventory_items"("property_id", "name");
CREATE INDEX "inventory_items_category_id_idx" ON "inventory_items"("category_id");
CREATE INDEX "inventory_items_created_by_idx" ON "inventory_items"("created_by");
CREATE UNIQUE INDEX "inventory_items_active_name" ON "inventory_items"("property_id", "category_id", lower("name")) WHERE "archived_at" IS NULL;
CREATE UNIQUE INDEX "stock_movements_seq_key" ON "stock_movements"("seq");
CREATE UNIQUE INDEX "stock_movements_expense_id_key" ON "stock_movements"("expense_id");
CREATE UNIQUE INDEX "stock_movements_reversed_movement_id_key" ON "stock_movements"("reversed_movement_id");
CREATE UNIQUE INDEX "stock_movements_request_key_key" ON "stock_movements"("request_key");
CREATE INDEX "stock_movements_item_id_seq_idx" ON "stock_movements"("item_id", "seq");
CREATE INDEX "stock_movements_room_id_idx" ON "stock_movements"("room_id");
CREATE INDEX "stock_movements_created_by_idx" ON "stock_movements"("created_by");
CREATE INDEX "expenses_created_by_idx" ON "expenses"("created_by");
CREATE INDEX "expenses_voided_by_idx" ON "expenses"("voided_by");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "expenses_voided_by_fkey" FOREIGN KEY ("voided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "inventory_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "inventory_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "inventory_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "stock_movements_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "stock_movements_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "stock_movements_reversed_movement_id_fkey" FOREIGN KEY ("reversed_movement_id") REFERENCES "stock_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "stock_movements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A movement updates its item's totals, so on hand and value are always the sum
-- of the movements. Usage and adjustments leave the average cost alone.
CREATE FUNCTION apply_stock_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE inventory_items SET
    quantity = quantity + NEW.quantity,
    value_minor = value_minor + NEW.total_cost_minor,
    average_cost_minor = CASE
      WHEN NEW.type IN ('purchase', 'reversal') AND quantity + NEW.quantity > 0
      THEN (value_minor + NEW.total_cost_minor) / (quantity + NEW.quantity)
      ELSE average_cost_minor
    END
  WHERE id = NEW.item_id
  RETURNING quantity, value_minor INTO NEW.balance_quantity, NEW.balance_value_minor;
  RETURN NEW;
END $$;
CREATE TRIGGER stock_movements_apply BEFORE INSERT ON stock_movements
FOR EACH ROW EXECUTE FUNCTION apply_stock_movement();

CREATE FUNCTION keep_stock_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements are never changed. Reverse them instead.';
END $$;
CREATE TRIGGER stock_movements_keep BEFORE UPDATE OR DELETE ON stock_movements
FOR EACH ROW EXECUTE FUNCTION keep_stock_movement();

-- Only a movement may change the totals of an item.
CREATE FUNCTION protect_stock_totals() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'Stock totals change only through a movement.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_items_totals BEFORE UPDATE ON inventory_items
FOR EACH ROW WHEN (
  (OLD.quantity, OLD.value_minor, OLD.average_cost_minor)
  IS DISTINCT FROM (NEW.quantity, NEW.value_minor, NEW.average_cost_minor)
) EXECUTE FUNCTION protect_stock_totals();

-- The expense of a stock purchase follows the purchase: it cannot be edited or
-- deleted, and is voided only once the purchase is reversed.
CREATE FUNCTION protect_stock_expense() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE purchase TEXT;
BEGIN
  SELECT id INTO purchase FROM stock_movements WHERE expense_id = OLD.id;
  IF purchase IS NOT NULL AND (
    TG_OP = 'DELETE'
    OR (OLD.property_id, OLD.category_id, OLD.description, OLD.amount, OLD.currency, OLD.expense_date)
      IS DISTINCT FROM (NEW.property_id, NEW.category_id, NEW.description, NEW.amount, NEW.currency, NEW.expense_date)
    OR NOT EXISTS (SELECT 1 FROM stock_movements WHERE reversed_movement_id = purchase)
  ) THEN
    RAISE EXCEPTION 'This expense belongs to a stock purchase. Reverse the purchase instead.';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER expenses_stock_purchase BEFORE UPDATE OR DELETE ON expenses
FOR EACH ROW EXECUTE FUNCTION protect_stock_expense();
