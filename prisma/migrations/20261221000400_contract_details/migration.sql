-- Contract terms, renewals, occupants, signed copies and the email log.

-- CreateEnum
CREATE TYPE "ContractFeeKind" AS ENUM ('water', 'internet', 'maintenance', 'other');

-- CreateEnum
CREATE TYPE "InvoiceKind" AS ENUM ('monthly', 'final');

-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('sending', 'sent', 'failed');

-- DropIndex
DROP INDEX "invoices_contract_id_period_key";

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "capacity" INTEGER;

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "checkout_key" TEXT,
ADD COLUMN     "created_by" TEXT,
ADD COLUMN     "due_day" INTEGER,
ADD COLUMN     "electricity_rate" DECIMAL(18,6),
ADD COLUMN     "moved_out_on" DATE,
ADD COLUMN     "renewed_from_id" TEXT,
ADD COLUMN     "water_rate" DECIMAL(18,6);

-- AlterTable
ALTER TABLE "contract_fees" ADD COLUMN     "kind" "ContractFeeKind" NOT NULL DEFAULT 'other';

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "kind" "InvoiceKind" NOT NULL DEFAULT 'monthly';

-- CreateTable
CREATE TABLE "contract_occupants" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "tenant_id" TEXT,
    "name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "contact" TEXT,
    "birth_date" DATE,
    "id_number" TEXT,
    "stay_from" DATE NOT NULL,
    "moved_out_on" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_occupants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_documents" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "replaced_at" TIMESTAMP(3),
    "uploaded_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_logs" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT,
    "tenant_id" TEXT,
    "kind" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "EmailStatus" NOT NULL DEFAULT 'sending',
    "error" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contract_occupants_contract_id_moved_out_on_idx" ON "contract_occupants"("contract_id", "moved_out_on");

-- CreateIndex
CREATE INDEX "contract_occupants_tenant_id_idx" ON "contract_occupants"("tenant_id");

-- CreateIndex
CREATE INDEX "contract_occupants_created_by_idx" ON "contract_occupants"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "contract_documents_storage_key_key" ON "contract_documents"("storage_key");

-- CreateIndex
CREATE INDEX "contract_documents_contract_id_idx" ON "contract_documents"("contract_id");

-- CreateIndex
CREATE INDEX "contract_documents_uploaded_by_idx" ON "contract_documents"("uploaded_by");

-- CreateIndex
CREATE INDEX "email_logs_contract_id_created_at_idx" ON "email_logs"("contract_id", "created_at");

-- CreateIndex
CREATE INDEX "email_logs_tenant_id_idx" ON "email_logs"("tenant_id");

-- CreateIndex
CREATE INDEX "email_logs_created_by_idx" ON "email_logs"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_checkout_key_key" ON "contracts"("checkout_key");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_renewed_from_id_key" ON "contracts"("renewed_from_id");

-- CreateIndex
CREATE INDEX "contracts_created_by_idx" ON "contracts"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_contract_id_period_kind_key" ON "invoices"("contract_id", "period", "kind");

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_renewed_from_id_fkey" FOREIGN KEY ("renewed_from_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_occupants" ADD CONSTRAINT "contract_occupants_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_occupants" ADD CONSTRAINT "contract_occupants_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_occupants" ADD CONSTRAINT "contract_occupants_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_documents" ADD CONSTRAINT "contract_documents_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_documents" ADD CONSTRAINT "contract_documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "rooms" ADD CONSTRAINT "rooms_capacity_check" CHECK ("capacity" BETWEEN 1 AND 50);
ALTER TABLE "contracts"
  ADD CONSTRAINT "contracts_rates_check" CHECK ("electricity_rate" >= 0 AND "water_rate" >= 0),
  ADD CONSTRAINT "contracts_due_day_check" CHECK ("due_day" BETWEEN 1 AND 28),
  ADD CONSTRAINT "contracts_moved_out_check" CHECK ("moved_out_on" >= "start_date"),
  ADD CONSTRAINT "contracts_renewal_check" CHECK ("renewed_from_id" <> "id");
-- One fixed water, internet and maintenance fee per contract.
CREATE UNIQUE INDEX "contract_fees_one_per_kind" ON "contract_fees"("contract_id", "kind") WHERE "kind" <> 'other';
ALTER TABLE "contract_occupants" ADD CONSTRAINT "contract_occupants_stay_check" CHECK ("moved_out_on" >= "stay_from");
CREATE UNIQUE INDEX "contract_occupants_one_per_tenant" ON "contract_occupants"("contract_id", "tenant_id") WHERE "tenant_id" IS NOT NULL;
ALTER TABLE "contract_documents" ADD CONSTRAINT "contract_documents_size_check" CHECK ("size_bytes" BETWEEN 1 AND 10485760);
CREATE UNIQUE INDEX "contract_documents_one_current" ON "contract_documents"("contract_id") WHERE "replaced_at" IS NULL;

-- Tenants already on a contract live in its room.
INSERT INTO "contract_occupants" ("id", "contract_id", "tenant_id", "name", "relationship", "stay_from", "moved_out_on")
SELECT gen_random_uuid()::text, c."id", t."id", t."name", 'tenant', c."start_date",
  CASE WHEN c."status" IN ('expired', 'terminated') THEN c."end_date" END
FROM "contract_tenants" ct JOIN "contracts" c ON c."id" = ct."contract_id" JOIN "tenants" t ON t."id" = ct."tenant_id";

-- Contracts are created in several places. Each tenant added to one becomes
-- its occupant here, so no caller can forget to.
CREATE FUNCTION "contract_tenants_add_occupant"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "contract_occupants" ("id", "contract_id", "tenant_id", "name", "relationship", "stay_from")
  SELECT gen_random_uuid()::text, NEW."contract_id", NEW."tenant_id", t."name", 'tenant', c."start_date"
  FROM "tenants" t, "contracts" c WHERE t."id" = NEW."tenant_id" AND c."id" = NEW."contract_id"
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "contract_tenants_occupant" AFTER INSERT ON "contract_tenants"
  FOR EACH ROW EXECUTE FUNCTION "contract_tenants_add_occupant"();
