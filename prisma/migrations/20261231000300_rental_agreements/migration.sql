-- Rental agreements: missing tenant columns, agreement_templates (draft +
-- immutable published versions), contract_agreements (one snapshot per contract),
-- and Row-Level Security matching the existing rhms_user_id() convention.

-- 1. Missing tenant fields (gender already exists for sex).
ALTER TABLE "tenants"
  ADD COLUMN "birth_year" SMALLINT,
  ADD COLUMN "ethnicity" TEXT,
  ADD COLUMN "occupation" TEXT,
  ADD COLUMN "national_id" TEXT,
  ADD COLUMN "home_address" TEXT;

-- 2. Template status enum and agreement_templates table.
CREATE TYPE "AgreementTemplateStatus" AS ENUM ('draft', 'published');

CREATE TABLE "agreement_templates" (
  "id"                      TEXT                      NOT NULL,
  "organization_id"         TEXT                      NOT NULL,
  "status"                  "AgreementTemplateStatus" NOT NULL DEFAULT 'draft',
  "version"                 INTEGER,

  "landlord_name"           TEXT,
  "landlord_sex"            "Gender",
  "landlord_year"           SMALLINT,
  "landlord_id"             TEXT,
  "landlord_phone"          TEXT,
  "landlord_address"        TEXT,

  "due_day"                 SMALLINT                  NOT NULL DEFAULT 5,
  "late_fee_per_day"        DECIMAL(10, 2)            NOT NULL DEFAULT 2,
  "cutoff_day"              SMALLINT                  NOT NULL DEFAULT 15,
  "default_min_stay_months" SMALLINT                  NOT NULL DEFAULT 6,

  "opening_paragraph"       TEXT                      NOT NULL DEFAULT '',
  "clauses"                 JSONB                     NOT NULL DEFAULT '[]'::jsonb,
  "signature_line"          TEXT                      NOT NULL DEFAULT '',

  "published_at"            TIMESTAMP(3),
  "published_by"            TEXT,
  "updated_by"              TEXT,
  "created_at"              TIMESTAMP(3)              NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"              TIMESTAMP(3)              NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "agreement_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "agreement_templates_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "agreement_templates_published_by_fkey" FOREIGN KEY ("published_by")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "agreement_templates_updated_by_fkey" FOREIGN KEY ("updated_by")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "agreement_templates_due_day_check" CHECK ("due_day" BETWEEN 1 AND 31),
  CONSTRAINT "agreement_templates_cutoff_day_check" CHECK ("cutoff_day" BETWEEN 1 AND 31),
  CONSTRAINT "agreement_templates_late_fee_check" CHECK ("late_fee_per_day" >= 0),
  CONSTRAINT "agreement_templates_min_stay_check" CHECK ("default_min_stay_months" >= 1),
  CONSTRAINT "agreement_templates_version_matches_status" CHECK (
    ("status" = 'draft' AND "version" IS NULL AND "published_at" IS NULL)
    OR ("status" = 'published' AND "version" IS NOT NULL AND "version" >= 1 AND "published_at" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "agreement_templates_organization_id_version_key"
  ON "agreement_templates"("organization_id", "version");
CREATE UNIQUE INDEX "agreement_templates_one_draft_per_org"
  ON "agreement_templates"("organization_id")
  WHERE "status" = 'draft';
CREATE INDEX "agreement_templates_organization_id_status_idx"
  ON "agreement_templates"("organization_id", "status");

-- Published versions can never be edited or deleted.
CREATE FUNCTION "agreement_templates_immutable_published"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'published' THEN
    RAISE EXCEPTION 'Published agreement template versions cannot be modified or deleted';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE TRIGGER "agreement_templates_immutable_published"
BEFORE UPDATE OR DELETE ON "agreement_templates"
FOR EACH ROW EXECUTE FUNCTION "agreement_templates_immutable_published"();

-- 3. contract_agreements table (one per contract; status is calculated, not stored).
CREATE TABLE "contract_agreements" (
  "id"                TEXT         NOT NULL,
  "contract_id"       TEXT         NOT NULL,
  "template_id"       TEXT,
  "template_version"  INTEGER      NOT NULL,
  "snapshot"          JSONB        NOT NULL,
  "min_stay_months"   SMALLINT     NOT NULL,
  "printed_at"        TIMESTAMP(3),
  "signed_at"         TIMESTAMP(3),
  "signed_file_paths" TEXT[]       NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "contract_agreements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contract_agreements_contract_id_fkey" FOREIGN KEY ("contract_id")
    REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "contract_agreements_template_id_fkey" FOREIGN KEY ("template_id")
    REFERENCES "agreement_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "contract_agreements_min_stay_check" CHECK ("min_stay_months" >= 1),
  CONSTRAINT "contract_agreements_template_version_check" CHECK ("template_version" >= 1)
);

CREATE UNIQUE INDEX "contract_agreements_contract_id_key"
  ON "contract_agreements"("contract_id");
CREATE INDEX "contract_agreements_template_id_idx"
  ON "contract_agreements"("template_id");

-- 4. Row-Level Security helpers & policies (matching 20261222000200_row_level_security).
CREATE FUNCTION rhms_org_visible(target_org text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT target_org IS NOT NULL AND rhms_user_id() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM "organization_members" om
            WHERE om."user_id" = rhms_user_id() AND om."organization_id" = target_org)
    OR EXISTS (SELECT 1 FROM "properties" p
               WHERE p."organization_id" = target_org AND p."owner_id" = rhms_user_id())
    OR EXISTS (SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
               WHERE ur."user_id" = rhms_user_id() AND r."code" = 'super_admin')
  )
$$;

CREATE FUNCTION rhms_org_admin(target_org text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT target_org IS NOT NULL AND rhms_user_id() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM "organization_members" om
            WHERE om."user_id" = rhms_user_id()
              AND om."organization_id" = target_org
              AND om."role" IN ('owner', 'admin'))
    OR EXISTS (SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
               WHERE ur."user_id" = rhms_user_id() AND r."code" = 'super_admin')
  )
$$;

ALTER TABLE "agreement_templates" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_read" ON "agreement_templates"
  FOR SELECT USING (rhms_org_visible("organization_id"));
CREATE POLICY "org_admin_insert" ON "agreement_templates"
  FOR INSERT WITH CHECK (rhms_org_admin("organization_id"));
CREATE POLICY "org_admin_update" ON "agreement_templates"
  FOR UPDATE
  USING (rhms_org_admin("organization_id"))
  WITH CHECK (rhms_org_admin("organization_id"));
CREATE POLICY "org_admin_delete" ON "agreement_templates"
  FOR DELETE USING (rhms_org_admin("organization_id"));

ALTER TABLE "contract_agreements" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contract_scope" ON "contract_agreements"
  USING (rhms_contract_visible("contract_id"))
  WITH CHECK (rhms_contract_visible("contract_id"));
