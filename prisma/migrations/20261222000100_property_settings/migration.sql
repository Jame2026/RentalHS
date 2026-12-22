ALTER TABLE "properties"
  ADD COLUMN "deleted_at" TIMESTAMP(3),
  ALTER COLUMN "country" SET DEFAULT 'Cambodia',
  ALTER COLUMN "deposit_months" SET DEFAULT 1,
  ADD CONSTRAINT "deleted_property_archived" CHECK ("deleted_at" IS NULL OR "archived_at" IS NOT NULL);
