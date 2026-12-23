BEGIN;
-- Keep existing translation codes and allow property-specific category names.
ALTER TABLE "asset_items" ALTER COLUMN "category" TYPE VARCHAR(80)
  USING "category"::text;
DROP TYPE "AssetCategory";
COMMIT;
