-- Asset tracking tables. They were first created with "prisma db push", so no
-- migration made them and a new database stopped at the next migration, which
-- needs asset_items. Databases that already have them are left unchanged.

DO $$ BEGIN
  CREATE TYPE "AssetCategory" AS ENUM ('APPLIANCE', 'FURNITURE', 'ACCESS_SECURITY', 'UTILITY_FITTING', 'KITCHENWARE', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetTrackingMode" AS ENUM ('INDIVIDUAL', 'BULK');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetLocationType" AS ENUM ('ROOM', 'COMMON_AREA', 'STORAGE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetCondition" AS ENUM ('NEW', 'GOOD', 'FAIR', 'DAMAGED', 'BROKEN', 'LOST');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetTrackingStatus" AS ENUM ('IN_USE', 'IN_STORAGE', 'UNDER_REPAIR', 'DISPOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetInspectionType" AS ENUM ('CHECK_IN', 'CHECK_OUT', 'ROUTINE_AUDIT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetInspectionStatus" AS ENUM ('DRAFT', 'FINALIZED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetDamageClassification" AS ENUM ('NONE', 'NORMAL_WEAR_AND_TEAR', 'TENANT_FAULT', 'MISSING');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetServiceType" AS ENUM ('PREVENTIVE_CLEANING', 'REPAIR', 'PART_REPLACEMENT', 'WARRANTY_CLAIM', 'INSPECTION');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetMaintenanceStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetPaidBy" AS ENUM ('LANDLORD', 'TENANT', 'WARRANTY');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AssetTransferReason" AS ENUM ('NEW_DEPLOYMENT', 'ROOM_SWAP', 'TENANT_REQUEST', 'REPAIR_OUT', 'REPAIR_RETURN', 'RETIRED', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "asset_items" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "room_id" TEXT,
    "asset_tag" TEXT,
    "serial_number" TEXT,
    "name" TEXT NOT NULL,
    "category" "AssetCategory" NOT NULL,
    "tracking_mode" "AssetTrackingMode" NOT NULL DEFAULT 'INDIVIDUAL',
    "brand" TEXT,
    "model" TEXT,
    "location_type" "AssetLocationType" NOT NULL,
    "location_detail" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "condition" "AssetCondition" NOT NULL DEFAULT 'NEW',
    "tracking_status" "AssetTrackingStatus" NOT NULL DEFAULT 'IN_USE',
    "currency" "Currency" NOT NULL,
    "purchase_date" DATE,
    "purchase_price" DECIMAL(10,2),
    "replacement_cost" DECIMAL(10,2),
    "useful_life_months" INTEGER,
    "warranty_expiry_date" DATE,
    "supplier_name" TEXT,
    "receipt_url" TEXT,
    "service_interval_days" INTEGER,
    "last_service_date" DATE,
    "next_service_date" DATE,
    "photo_urls" JSONB NOT NULL DEFAULT '[]',
    "is_tenant_owned" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "asset_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "asset_inspections" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "type" "AssetInspectionType" NOT NULL,
    "inspected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inspected_by" TEXT NOT NULL,
    "tenant_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "tenant_signed_at" TIMESTAMP(3),
    "status" "AssetInspectionStatus" NOT NULL DEFAULT 'DRAFT',
    "total_deduction_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "summary_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_inspections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "asset_inspection_items" (
    "id" TEXT NOT NULL,
    "inspection_id" TEXT NOT NULL,
    "asset_item_id" TEXT NOT NULL,
    "item_name_snapshot" TEXT NOT NULL,
    "expected_quantity" INTEGER NOT NULL,
    "actual_quantity" INTEGER NOT NULL,
    "condition" "AssetCondition" NOT NULL,
    "damage_classification" "AssetDamageClassification",
    "charge_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "charge_note" TEXT,
    "photo_urls" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "asset_inspection_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "asset_maintenance_logs" (
    "id" TEXT NOT NULL,
    "asset_item_id" TEXT NOT NULL,
    "maintenance_ticket_id" TEXT,
    "service_type" "AssetServiceType" NOT NULL,
    "status" "AssetMaintenanceStatus" NOT NULL DEFAULT 'SCHEDULED',
    "service_date" DATE NOT NULL,
    "issue_description" TEXT NOT NULL,
    "resolution_notes" TEXT,
    "cost" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "paid_by" "AssetPaidBy" NOT NULL DEFAULT 'LANDLORD',
    "technician_name" TEXT,
    "technician_phone" TEXT,
    "receipt_url" TEXT,
    "expense_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_maintenance_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "asset_transfer_logs" (
    "id" TEXT NOT NULL,
    "asset_item_id" TEXT NOT NULL,
    "quantity_moved" INTEGER NOT NULL DEFAULT 1,
    "from_location_type" "AssetLocationType" NOT NULL,
    "to_location_type" "AssetLocationType" NOT NULL,
    "from_room_id" TEXT,
    "to_room_id" TEXT,
    "from_location_detail" TEXT,
    "to_location_detail" TEXT,
    "reason" "AssetTransferReason" NOT NULL,
    "notes" TEXT,
    "moved_by" TEXT NOT NULL,
    "moved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_transfer_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "asset_items_property_id_room_id_deleted_at_idx" ON "asset_items"("property_id", "room_id", "deleted_at");

CREATE INDEX IF NOT EXISTS "asset_items_property_id_tracking_status_next_service_date_idx" ON "asset_items"("property_id", "tracking_status", "next_service_date");

CREATE INDEX IF NOT EXISTS "asset_items_property_id_asset_tag_idx" ON "asset_items"("property_id", "asset_tag");

CREATE INDEX IF NOT EXISTS "asset_items_created_by_idx" ON "asset_items"("created_by");

CREATE INDEX IF NOT EXISTS "asset_inspections_contract_id_type_idx" ON "asset_inspections"("contract_id", "type");

CREATE INDEX IF NOT EXISTS "asset_inspections_room_id_idx" ON "asset_inspections"("room_id");

CREATE INDEX IF NOT EXISTS "asset_inspections_inspected_by_idx" ON "asset_inspections"("inspected_by");

CREATE INDEX IF NOT EXISTS "asset_inspection_items_inspection_id_idx" ON "asset_inspection_items"("inspection_id");

CREATE INDEX IF NOT EXISTS "asset_inspection_items_asset_item_id_idx" ON "asset_inspection_items"("asset_item_id");

CREATE UNIQUE INDEX IF NOT EXISTS "asset_maintenance_logs_expense_id_key" ON "asset_maintenance_logs"("expense_id");

CREATE INDEX IF NOT EXISTS "asset_maintenance_logs_asset_item_id_status_idx" ON "asset_maintenance_logs"("asset_item_id", "status");

CREATE INDEX IF NOT EXISTS "asset_maintenance_logs_service_date_idx" ON "asset_maintenance_logs"("service_date");

CREATE INDEX IF NOT EXISTS "asset_transfer_logs_asset_item_id_moved_at_idx" ON "asset_transfer_logs"("asset_item_id", "moved_at");

CREATE INDEX IF NOT EXISTS "asset_transfer_logs_moved_by_idx" ON "asset_transfer_logs"("moved_by");

DO $$ BEGIN
  ALTER TABLE "asset_items" ADD CONSTRAINT "asset_items_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_items" ADD CONSTRAINT "asset_items_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_items" ADD CONSTRAINT "asset_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_inspections" ADD CONSTRAINT "asset_inspections_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_inspections" ADD CONSTRAINT "asset_inspections_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_inspections" ADD CONSTRAINT "asset_inspections_inspected_by_fkey" FOREIGN KEY ("inspected_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_inspection_items" ADD CONSTRAINT "asset_inspection_items_inspection_id_fkey" FOREIGN KEY ("inspection_id") REFERENCES "asset_inspections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_inspection_items" ADD CONSTRAINT "asset_inspection_items_asset_item_id_fkey" FOREIGN KEY ("asset_item_id") REFERENCES "asset_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_maintenance_logs" ADD CONSTRAINT "asset_maintenance_logs_asset_item_id_fkey" FOREIGN KEY ("asset_item_id") REFERENCES "asset_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_maintenance_logs" ADD CONSTRAINT "asset_maintenance_logs_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_transfer_logs" ADD CONSTRAINT "asset_transfer_logs_asset_item_id_fkey" FOREIGN KEY ("asset_item_id") REFERENCES "asset_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "asset_transfer_logs" ADD CONSTRAINT "asset_transfer_logs_moved_by_fkey" FOREIGN KEY ("moved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
