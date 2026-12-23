ALTER TYPE "StockMovementType" ADD VALUE 'opening';
ALTER TYPE "StockMovementType" ADD VALUE 'transfer';
ALTER TYPE "StockMovementType" ADD VALUE 'returned';

ALTER TABLE inventory_items
  ADD COLUMN sku_number SERIAL NOT NULL,
  ADD COLUMN brand TEXT,
  ADD COLUMN subcategory TEXT,
  ADD COLUMN barcode TEXT,
  ADD COLUMN storage_location TEXT,
  ADD COLUMN preferred_supplier TEXT,
  ADD COLUMN image TEXT;
CREATE UNIQUE INDEX inventory_items_sku_number_key ON inventory_items(sku_number);
ALTER TABLE stock_movements DROP CONSTRAINT stock_movements_shape_check,
  ADD CONSTRAINT stock_movements_shape_check CHECK (
    unit_cost >= 0 AND CASE type::text
      WHEN 'purchase' THEN quantity > 0 AND total_cost_minor > 0 AND expense_id IS NOT NULL
      WHEN 'usage' THEN quantity < 0 AND total_cost_minor <= 0 AND room_id IS NOT NULL
      WHEN 'adjustment' THEN quantity <> 0 AND reason IS NOT NULL
      WHEN 'opening' THEN quantity > 0 AND total_cost_minor >= 0 AND expense_id IS NULL
      WHEN 'transfer' THEN quantity = 0 AND total_cost_minor = 0 AND expense_id IS NULL AND reason IS NOT NULL
      WHEN 'returned' THEN quantity > 0 AND total_cost_minor >= 0 AND expense_id IS NULL AND reversed_movement_id IS NOT NULL AND room_id IS NOT NULL
      WHEN 'reversal' THEN quantity <> 0 AND reversed_movement_id IS NOT NULL AND reason IS NOT NULL
      ELSE FALSE END
  );

CREATE OR REPLACE FUNCTION apply_stock_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE inventory_items SET
    quantity = quantity + NEW.quantity,
    value_minor = value_minor + NEW.total_cost_minor,
    average_cost_minor = CASE
      WHEN NEW.type::text IN ('purchase', 'reversal', 'opening', 'returned') AND quantity + NEW.quantity > 0
      THEN (value_minor + NEW.total_cost_minor) / (quantity + NEW.quantity)
      ELSE average_cost_minor
    END
  WHERE id = NEW.item_id
  RETURNING quantity, value_minor INTO NEW.balance_quantity, NEW.balance_value_minor;
  RETURN NEW;
END $$;
