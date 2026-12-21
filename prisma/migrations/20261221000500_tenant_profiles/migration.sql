-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('male', 'female', 'other');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN "birth_date" DATE,
ADD COLUMN "emergency_name" TEXT,
ADD COLUMN "emergency_phone" TEXT,
ADD COLUMN "emergency_relationship" TEXT,
ADD COLUMN "gender" "Gender",
ADD COLUMN "photo_key" TEXT,
ADD COLUMN "photo_type" TEXT,
ADD COLUMN "property_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "tenants_photo_key_key" ON "tenants"("photo_key");

-- CreateIndex
CREATE INDEX "tenants_property_id_idx" ON "tenants"("property_id");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A tenant's birth date now belongs to the person, not to one contract.
UPDATE "tenants" t SET "birth_date" = o."birth_date"
FROM (
  SELECT DISTINCT ON ("tenant_id") "tenant_id", "birth_date" FROM "contract_occupants"
  WHERE "tenant_id" IS NOT NULL AND "birth_date" IS NOT NULL
  ORDER BY "tenant_id", "stay_from" DESC
) o WHERE o."tenant_id" = t."id";

UPDATE "tenants" t SET "property_id" = c."property_id"
FROM (
  SELECT DISTINCT ON (ct."tenant_id") ct."tenant_id", f."property_id"
  FROM "contract_tenants" ct JOIN "contracts" c ON c."id" = ct."contract_id"
  JOIN "rooms" r ON r."id" = c."room_id" JOIN "floors" f ON f."id" = r."floor_id"
  ORDER BY ct."tenant_id", c."start_date" DESC
) c WHERE c."tenant_id" = t."id";
