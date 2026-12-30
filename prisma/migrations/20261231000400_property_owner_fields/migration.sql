-- Add optional landlord/owner identity fields to properties so rental
-- agreements automatically pull Party A from the rented property.
ALTER TABLE "properties"
  ADD COLUMN "owner_sex" "Gender",
  ADD COLUMN "owner_year" SMALLINT,
  ADD COLUMN "owner_national_id" TEXT,
  ADD COLUMN "owner_address" TEXT;
