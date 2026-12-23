-- Running numbers for tenant (TN) and contract (RC) codes. Existing records are
-- numbered in the order they were added.
BEGIN;
LOCK TABLE "tenants", "contracts" IN ACCESS EXCLUSIVE MODE;

CREATE SEQUENCE "tenants_number_seq" AS integer;
ALTER TABLE "tenants" ADD COLUMN "number" INTEGER;
UPDATE "tenants" t SET "number" = n."number"
FROM (
  SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS "number"
  FROM "tenants"
) n
WHERE n."id" = t."id";
SELECT setval('tenants_number_seq', (SELECT count(*) + 1 FROM "tenants"), false);
ALTER TABLE "tenants"
  ALTER COLUMN "number" SET DEFAULT nextval('tenants_number_seq'),
  ALTER COLUMN "number" SET NOT NULL;
ALTER SEQUENCE "tenants_number_seq" OWNED BY "tenants"."number";
CREATE UNIQUE INDEX "tenants_number_key" ON "tenants"("number");

CREATE SEQUENCE "contracts_number_seq" AS integer;
ALTER TABLE "contracts" ADD COLUMN "number" INTEGER;
UPDATE "contracts" t SET "number" = n."number"
FROM (
  SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS "number"
  FROM "contracts"
) n
WHERE n."id" = t."id";
SELECT setval('contracts_number_seq', (SELECT count(*) + 1 FROM "contracts"), false);
ALTER TABLE "contracts"
  ALTER COLUMN "number" SET DEFAULT nextval('contracts_number_seq'),
  ALTER COLUMN "number" SET NOT NULL;
ALTER SEQUENCE "contracts_number_seq" OWNED BY "contracts"."number";
CREATE UNIQUE INDEX "contracts_number_key" ON "contracts"("number");
COMMIT;
