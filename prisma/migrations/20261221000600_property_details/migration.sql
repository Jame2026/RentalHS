-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('apartment', 'rental_house', 'condominium', 'commercial', 'other');

-- AlterTable
ALTER TABLE "properties" ADD COLUMN "archived_at" TIMESTAMP(3),
ADD COLUMN "code" TEXT,
ADD COLUMN "description" TEXT,
ADD COLUMN "type" "PropertyType";

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN "archived_at" TIMESTAMP(3),
ADD COLUMN "currency" "Currency" NOT NULL DEFAULT 'USD',
ADD COLUMN "maintenance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "notes" TEXT,
ADD COLUMN "property_id" TEXT,
ALTER COLUMN "rent" SET DATA TYPE DECIMAL(18,2);

-- Existing properties are numbered from the oldest.
UPDATE "properties" p SET "code" = 'PROP-' || lpad(x.n::text, greatest(3, length(x.n::text)), '0')
FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS n FROM "properties") x
WHERE x."id" = p."id";

-- The next free code. It skips codes that were typed by hand.
CREATE SEQUENCE "property_code_seq";
SELECT setval('property_code_seq', (SELECT count(*) + 1 FROM "properties"), false);
CREATE FUNCTION "next_property_code"() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  n text;
  next_code text;
BEGIN
  LOOP
    n := nextval('property_code_seq')::text;
    next_code := 'PROP-' || lpad(n, greatest(3, length(n)), '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM "properties" WHERE "code" = next_code);
  END LOOP;
  RETURN next_code;
END;
$$;
ALTER TABLE "properties" ALTER COLUMN "code" SET DEFAULT next_property_code(),
ALTER COLUMN "code" SET NOT NULL,
ADD CONSTRAINT "properties_code_check" CHECK ("code" = upper("code") AND "code" <> '');

-- CreateIndex
CREATE UNIQUE INDEX "properties_code_key" ON "properties"("code");

-- A room's property always comes from its floor.
CREATE FUNCTION "rooms_set_property"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT "property_id" INTO NEW."property_id" FROM "floors" WHERE "id" = NEW."floor_id";
  RETURN NEW;
END;
$$;
CREATE TRIGGER "rooms_property" BEFORE INSERT OR UPDATE OF "floor_id", "property_id" ON "rooms"
  FOR EACH ROW EXECUTE FUNCTION "rooms_set_property"();
UPDATE "rooms" SET "property_id" = "property_id";

-- Stops here, changing nothing, if a property already uses one number twice.
CREATE UNIQUE INDEX "rooms_property_unit_key" ON "rooms"("property_id", lower("unit"));

INSERT INTO "room_types" ("id", "name")
SELECT gen_random_uuid()::text, name
FROM unnest(ARRAY['Single Room', 'Studio', '1 Bedroom Unit', '2 Bedroom Unit']) AS name
ON CONFLICT ("name") DO NOTHING;
