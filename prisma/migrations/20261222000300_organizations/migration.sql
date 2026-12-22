-- Organizations: the customer account above properties.
--
-- Existing data moves without loss: every user who owns a property gets one
-- organization, named after them, that holds all of their properties. Staff
-- with a property membership join that organization as members.

CREATE TYPE "OrganizationRole" AS ENUM ('owner', 'admin', 'member');

CREATE TABLE "organizations" (
  "id"         TEXT         NOT NULL,
  "name"       TEXT         NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organizations_name_present" CHECK (length(trim("name")) > 0)
);

CREATE TABLE "organization_members" (
  "organization_id" TEXT               NOT NULL,
  "user_id"         TEXT               NOT NULL,
  "role"            "OrganizationRole" NOT NULL DEFAULT 'member',
  "created_at"      TIMESTAMP(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_members_pkey" PRIMARY KEY ("organization_id", "user_id"),
  CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "organization_members_user_id_idx" ON "organization_members"("user_id");
-- An organization has exactly one owner role holder at a time.
CREATE UNIQUE INDEX "organization_members_one_owner"
  ON "organization_members"("organization_id") WHERE "role" = 'owner';

-- Backfill: one organization per property owner. The ID is derived from the
-- owner so the mapping below is direct and the migration is repeatable.
INSERT INTO "organizations" ("id", "name")
SELECT 'org-' || u."id", COALESCE(NULLIF(trim(u."name"), ''), 'My organization')
FROM "users" u
WHERE EXISTS (SELECT 1 FROM "properties" p WHERE p."owner_id" = u."id");

INSERT INTO "organization_members" ("organization_id", "user_id", "role")
SELECT 'org-' || o."user_id", o."user_id", 'owner'
FROM (SELECT DISTINCT "owner_id" AS "user_id" FROM "properties") o;

ALTER TABLE "properties" ADD COLUMN "organization_id" TEXT;
UPDATE "properties" SET "organization_id" = 'org-' || "owner_id";
ALTER TABLE "properties"
  ALTER COLUMN "organization_id" SET NOT NULL,
  ADD CONSTRAINT "properties_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "properties_organization_id_idx" ON "properties"("organization_id");

-- Anyone with access to a property belongs to its organization. The trigger
-- keeps that true for memberships added later; this covers existing ones.
INSERT INTO "organization_members" ("organization_id", "user_id", "role")
SELECT DISTINCT p."organization_id", m."user_id", 'member'::"OrganizationRole"
FROM "memberships" m
JOIN "properties" p ON p."id" = m."property_id"
ON CONFLICT DO NOTHING;

CREATE FUNCTION "memberships_join_organization"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "organization_members" ("organization_id", "user_id")
  SELECT p."organization_id", NEW."user_id"
  FROM "properties" p
  WHERE p."id" = NEW."property_id"
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;

CREATE TRIGGER "memberships_join_organization"
AFTER INSERT OR UPDATE OF "property_id", "user_id" ON "memberships"
FOR EACH ROW EXECUTE FUNCTION "memberships_join_organization"();
