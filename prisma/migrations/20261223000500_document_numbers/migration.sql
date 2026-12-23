-- Each organization numbers its own tenants, contracts, invoices, payments and
-- receipts. Numbers already given out are saved as they are shown today.
BEGIN;

CREATE TYPE "DocumentKind" AS ENUM ('tenant', 'contract', 'invoice', 'payment', 'receipt');

CREATE TABLE "document_numbers" (
  "organization_id" TEXT           NOT NULL,
  "kind"            "DocumentKind" NOT NULL,
  "prefix"          TEXT           NOT NULL,
  "digits"          SMALLINT       NOT NULL,
  "next_number"     INTEGER        NOT NULL DEFAULT 1,
  "updated_at"      TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_numbers_pkey" PRIMARY KEY ("organization_id", "kind"),
  CONSTRAINT "document_numbers_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "document_numbers_prefix_check" CHECK ("prefix" ~ '^[A-Z0-9]{1,10}$'),
  CONSTRAINT "document_numbers_digits_check" CHECK ("digits" BETWEEN 3 AND 8),
  CONSTRAINT "document_numbers_next_number_check" CHECK ("next_number" > 0)
);

-- Every organization has its five counters from the start.
CREATE FUNCTION "organizations_add_numbers"() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO "document_numbers" ("organization_id", "kind", "prefix", "digits")
  VALUES (NEW."id", 'tenant', 'TN', 4), (NEW."id", 'contract', 'RC', 4),
         (NEW."id", 'invoice', 'INV', 5), (NEW."id", 'payment', 'PAY', 6),
         (NEW."id", 'receipt', 'REC', 6);
  RETURN NEW;
END $$;
CREATE TRIGGER "organizations_add_numbers"
AFTER INSERT ON "organizations"
FOR EACH ROW EXECUTE FUNCTION "organizations_add_numbers"();

INSERT INTO "document_numbers" ("organization_id", "kind", "prefix", "digits")
SELECT o."id", d."kind"::"DocumentKind", d."prefix", d."digits"
FROM "organizations" o
CROSS JOIN (VALUES ('tenant', 'TN', 4), ('contract', 'RC', 4), ('invoice', 'INV', 5),
                   ('payment', 'PAY', 6), ('receipt', 'REC', 6)) d("kind", "prefix", "digits");

-- Takes the next number. The row stays locked until the caller commits, so two
-- sessions never get the same one and a failed save does not use one up.
CREATE FUNCTION "next_document_number"(organization text, document "DocumentKind", stamp text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE result text;
BEGIN
  UPDATE "document_numbers" SET "next_number" = "next_number" + 1
  WHERE "organization_id" = organization AND "kind" = document
  RETURNING "prefix" || '-' || stamp || '-' ||
    lpad(("next_number" - 1)::text,
         GREATEST("digits", length(("next_number" - 1)::text)), '0')
  INTO result;
  IF result IS NULL THEN
    RAISE EXCEPTION 'No % numbering for organization %', document, organization;
  END IF;
  RETURN result;
END $$;

-- Save the tenant and contract codes instead of building them when shown.
ALTER TABLE "tenants" ALTER COLUMN "number" DROP DEFAULT, ALTER COLUMN "number" DROP NOT NULL;
ALTER TABLE "contracts" ALTER COLUMN "number" DROP DEFAULT;
DROP SEQUENCE "tenants_number_seq";
DROP SEQUENCE "contracts_number_seq";
ALTER TABLE "tenants" ALTER COLUMN "number" TYPE TEXT USING
  'TN-' || to_char("created_at", 'YYYY') || '-' ||
  lpad("number"::text, GREATEST(4, length("number"::text)), '0');
ALTER TABLE "contracts" ALTER COLUMN "number" TYPE TEXT USING
  'RC-' || to_char("start_date", 'YYYY') || '-' ||
  lpad("number"::text, GREATEST(4, length("number"::text)), '0');

ALTER TABLE "tenants" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "contracts" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "invoices" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "payments" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "receipts" ADD COLUMN "organization_id" TEXT;

UPDATE "contracts" c SET "organization_id" = p."organization_id"
FROM "rooms" r JOIN "properties" p ON p."id" = r."property_id"
WHERE r."id" = c."room_id";
UPDATE "tenants" t SET "organization_id" = COALESCE(
  (SELECT c."organization_id" FROM "contract_tenants" ct
   JOIN "contracts" c ON c."id" = ct."contract_id"
   WHERE ct."tenant_id" = t."id" ORDER BY c."start_date" DESC, c."id" LIMIT 1),
  (SELECT p."organization_id" FROM "properties" p WHERE p."id" = t."property_id"));
-- A tenant tied to no property is numbered again on joining one.
UPDATE "tenants" SET "number" = NULL WHERE "organization_id" IS NULL;
UPDATE "invoices" i SET "organization_id" = c."organization_id"
FROM "contracts" c WHERE c."id" = i."contract_id";
UPDATE "payments" p SET "organization_id" = COALESCE(
  (SELECT i."organization_id" FROM "payment_allocations" a
   JOIN "invoices" i ON i."id" = a."invoice_id"
   WHERE a."payment_id" = p."id" ORDER BY i."id" LIMIT 1),
  (SELECT t."organization_id" FROM "tenants" t WHERE t."id" = p."tenant_id"));
UPDATE "receipts" r SET "organization_id" = p."organization_id"
FROM "payments" p WHERE p."id" = r."payment_id";

-- Continue after the highest number each organization already has.
UPDATE "document_numbers" d SET "next_number" = used."last" + 1
FROM (
  SELECT "organization_id", "kind", MAX(substring("number" FROM '[0-9]+$')::integer) AS "last"
  FROM (
    SELECT "organization_id", 'tenant' AS "kind", "number" FROM "tenants"
    UNION ALL SELECT "organization_id", 'contract', "number" FROM "contracts"
    UNION ALL SELECT "organization_id", 'invoice', "number" FROM "invoices"
    UNION ALL SELECT "organization_id", 'payment', "number" FROM "payments"
    UNION ALL SELECT "organization_id", 'receipt', "number" FROM "receipts"
  ) n
  WHERE "number" ~ '^(TN|RC|INV|PAY|REC)-[0-9]{4,6}-[0-9]{1,9}$'
  GROUP BY 1, 2
) used
WHERE d."organization_id" = used."organization_id" AND d."kind"::text = used."kind";

-- Two organizations may now both have an INV-202612-00001.
DROP INDEX "tenants_number_key";
DROP INDEX "contracts_number_key";
DROP INDEX "invoices_number_key";
DROP INDEX "payments_number_key";
DROP INDEX "receipts_number_key";
CREATE UNIQUE INDEX "tenants_organization_id_number_key" ON "tenants"("organization_id", "number");
CREATE UNIQUE INDEX "contracts_organization_id_number_key" ON "contracts"("organization_id", "number");
CREATE UNIQUE INDEX "invoices_organization_id_number_key" ON "invoices"("organization_id", "number");
CREATE UNIQUE INDEX "payments_organization_id_number_key" ON "payments"("organization_id", "number");
CREATE UNIQUE INDEX "receipts_organization_id_number_key" ON "receipts"("organization_id", "number");

DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['tenants', 'contracts', 'invoices', 'payments', 'receipts'] LOOP
    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("organization_id")
         REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE',
      target, target || '_organization_id_fkey');
  END LOOP;
END $$;

-- The database numbers tenants and contracts, whichever screen adds them.
CREATE FUNCTION "contracts_set_number"() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT p."organization_id" INTO NEW."organization_id"
  FROM "rooms" r JOIN "properties" p ON p."id" = r."property_id"
  WHERE r."id" = NEW."room_id";
  IF NEW."number" IS NULL AND NEW."organization_id" IS NOT NULL THEN
    -- Some screens add the tenant first and others the contract. Locking in
    -- one order keeps them from waiting on each other.
    PERFORM 1 FROM "document_numbers"
    WHERE "organization_id" = NEW."organization_id" AND "kind" = 'tenant' FOR UPDATE;
    NEW."number" := "next_document_number"(
      NEW."organization_id", 'contract', to_char(NEW."start_date", 'YYYY'));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "contracts_set_number"
BEFORE INSERT ON "contracts"
FOR EACH ROW EXECUTE FUNCTION "contracts_set_number"();

-- A tenant is numbered on joining a property, or else on the first contract.
CREATE FUNCTION "tenants_set_number"() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW."organization_id" IS NULL AND NEW."property_id" IS NOT NULL THEN
    SELECT p."organization_id" INTO NEW."organization_id"
    FROM "properties" p WHERE p."id" = NEW."property_id";
  END IF;
  IF NEW."number" IS NULL AND NEW."organization_id" IS NOT NULL THEN
    NEW."number" := "next_document_number"(NEW."organization_id", 'tenant',
      to_char(NEW."created_at" + interval '7 hours', 'YYYY'));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "tenants_set_number"
BEFORE INSERT OR UPDATE OF "property_id", "organization_id" ON "tenants"
FOR EACH ROW EXECUTE FUNCTION "tenants_set_number"();

CREATE FUNCTION "contract_tenants_set_number"() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE "tenants" t SET "organization_id" = c."organization_id"
  FROM "contracts" c
  WHERE c."id" = NEW."contract_id" AND t."id" = NEW."tenant_id"
    AND t."organization_id" IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER "contract_tenants_set_number"
AFTER INSERT ON "contract_tenants"
FOR EACH ROW EXECUTE FUNCTION "contract_tenants_set_number"();

-- Invoices, payments and receipts belong to the organization of their parent.
CREATE FUNCTION "documents_set_organization"() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW."organization_id" IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'invoices' THEN
    SELECT "organization_id" INTO NEW."organization_id"
    FROM "contracts" WHERE "id" = NEW."contract_id";
  ELSIF TG_TABLE_NAME = 'payments' THEN
    SELECT "organization_id" INTO NEW."organization_id"
    FROM "tenants" WHERE "id" = NEW."tenant_id";
  ELSE
    SELECT "organization_id" INTO NEW."organization_id"
    FROM "payments" WHERE "id" = NEW."payment_id";
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "invoices_set_organization" BEFORE INSERT ON "invoices"
FOR EACH ROW EXECUTE FUNCTION "documents_set_organization"();
CREATE TRIGGER "payments_set_organization" BEFORE INSERT ON "payments"
FOR EACH ROW EXECUTE FUNCTION "documents_set_organization"();
CREATE TRIGGER "receipts_set_organization" BEFORE INSERT ON "receipts"
FOR EACH ROW EXECUTE FUNCTION "documents_set_organization"();

DROP SEQUENCE "invoice_number_seq";
DROP SEQUENCE "payment_number_seq";
DROP SEQUENCE "receipt_number_seq";

COMMIT;
