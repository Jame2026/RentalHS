-- CreateEnum
CREATE TYPE "PropertyStatus" AS ENUM ('active', 'inactive', 'under_construction', 'maintenance');
CREATE TYPE "RateBasis" AS ENUM ('metered', 'person', 'room');
CREATE TYPE "LateFeeType" AS ENUM ('none', 'fixed', 'percentage');
CREATE TYPE "PropertyFileKind" AS ENUM ('cover', 'gallery', 'floor_plan', 'legal', 'payment_qr');

-- AlterEnum. The value is not used in this migration.
ALTER TYPE "ContractFeeKind" ADD VALUE 'trash' AFTER 'water';

-- The property types of the business requirement replace the earlier ones.
ALTER TYPE "PropertyType" RENAME TO "PropertyType_old";
CREATE TYPE "PropertyType" AS ENUM ('room_rental', 'apartment', 'house', 'villa', 'condo', 'mixed');
ALTER TABLE "properties" ALTER COLUMN "type" TYPE "PropertyType" USING (
  CASE "type"::text
    WHEN 'apartment' THEN 'apartment'
    WHEN 'condominium' THEN 'condo'
    WHEN 'commercial' THEN 'mixed'
    WHEN 'other' THEN 'mixed'
    ELSE 'room_rental'
  END::"PropertyType"),
ALTER COLUMN "type" SET DEFAULT 'room_rental',
ALTER COLUMN "type" SET NOT NULL;
DROP TYPE "PropertyType_old";

-- AlterTable
ALTER TABLE "properties" ADD COLUMN "status" "PropertyStatus" NOT NULL DEFAULT 'active',
ADD COLUMN "commune" TEXT,
ADD COLUMN "district" TEXT,
ADD COLUMN "province" TEXT,
ADD COLUMN "postal_code" TEXT,
ADD COLUMN "country" TEXT,
ADD COLUMN "latitude" DECIMAL(9,6),
ADD COLUMN "longitude" DECIMAL(9,6),
ADD COLUMN "maps_url" TEXT,
ADD COLUMN "owner_name" TEXT,
ADD COLUMN "owner_phone" TEXT,
ADD COLUMN "owner_email" TEXT,
ADD COLUMN "manager_name" TEXT,
ADD COLUMN "manager_phone" TEXT,
ADD COLUMN "emergency_contact" TEXT,
ADD COLUMN "currency" "Currency" NOT NULL DEFAULT 'USD',
ADD COLUMN "trash_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "wifi_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "motorbike_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "car_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "common_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "due_day" SMALLINT,
ADD COLUMN "grace_days" SMALLINT NOT NULL DEFAULT 0,
ADD COLUMN "late_fee_type" "LateFeeType",
ADD COLUMN "late_fee_value" DECIMAL(10,2),
ADD COLUMN "deposit_months" DECIMAL(4,2),
ADD COLUMN "bank_name" TEXT,
ADD COLUMN "account_name" TEXT,
ADD COLUMN "account_number" TEXT,
ADD COLUMN "payment_note" TEXT,
ADD COLUMN "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "curfew" TEXT,
ADD COLUMN "pets_allowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "smoking_allowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "house_rules" TEXT,
ADD COLUMN "created_by" TEXT,
ADD CONSTRAINT "properties_place_check" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180),
ADD CONSTRAINT "properties_fees_check" CHECK ("trash_fee" >= 0 AND "wifi_fee" >= 0 AND "motorbike_fee" >= 0 AND "car_fee" >= 0 AND "common_fee" >= 0 AND "deposit_months" >= 0),
ADD CONSTRAINT "properties_terms_check" CHECK ("due_day" BETWEEN 1 AND 31 AND "grace_days" BETWEEN 0 AND 90),
ADD CONSTRAINT "properties_late_fee_check" CHECK ("late_fee_value" >= 0 AND ("late_fee_type" <> 'percentage' OR "late_fee_value" <= 100));

ALTER TABLE "contracts" ADD COLUMN "motorbikes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "cars" INTEGER NOT NULL DEFAULT 0,
ADD CONSTRAINT "contracts_vehicles_check" CHECK ("motorbikes" BETWEEN 0 AND 20 AND "cars" BETWEEN 0 AND 20);

ALTER TABLE "utility_rates" ADD COLUMN "basis" "RateBasis" NOT NULL DEFAULT 'metered',
ADD CONSTRAINT "utility_rates_basis_check" CHECK ("utility" = 'water' OR "basis" = 'metered');

-- A contract fee of 0 means none, even when the property has a default.
ALTER TABLE "contract_fees" DROP CONSTRAINT "contract_fees_amount_check",
ADD CONSTRAINT "contract_fees_amount_check" CHECK ("amount_minor" >= 0);

-- CreateTable
CREATE TABLE "property_files" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "kind" "PropertyFileKind" NOT NULL,
    "title" TEXT,
    "expires_on" DATE,
    "storage_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_files_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "property_files_size_check" CHECK ("size_bytes" BETWEEN 1 AND 10485760)
);

-- CreateIndex
CREATE UNIQUE INDEX "property_files_storage_key_key" ON "property_files"("storage_key");
CREATE INDEX "property_files_property_id_kind_idx" ON "property_files"("property_id", "kind");
CREATE INDEX "property_files_uploaded_by_idx" ON "property_files"("uploaded_by");
CREATE UNIQUE INDEX "property_files_one_kind" ON "property_files"("property_id", "kind") WHERE "kind" IN ('cover', 'payment_qr');
CREATE INDEX "properties_created_by_idx" ON "properties"("created_by");

-- AddForeignKey
ALTER TABLE "property_files" ADD CONSTRAINT "property_files_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "property_files" ADD CONSTRAINT "property_files_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "properties" ADD CONSTRAINT "properties_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
