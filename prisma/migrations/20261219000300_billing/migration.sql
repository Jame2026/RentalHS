-- G13 monthly billing. Money is stored in integer minor units: USD cents and
-- whole riel. Existing invoice totals are converted, not dropped.

CREATE TYPE "ChargeKind" AS ENUM ('charge', 'discount');
CREATE TYPE "InvoiceItemKind" AS ENUM ('rent', 'fee', 'electricity', 'water', 'charge', 'discount', 'penalty', 'other');

ALTER TABLE "invoices" ADD COLUMN "total_minor" BIGINT;
UPDATE "invoices" SET "total_minor" = ROUND("total" * CASE "currency" WHEN 'USD' THEN 100 ELSE 1 END)::BIGINT;
ALTER TABLE "invoices" ALTER COLUMN "total_minor" SET NOT NULL;
ALTER TABLE "invoices" DROP COLUMN "total";
ALTER TABLE "invoices"
  ADD COLUMN "period" DATE,
  ADD COLUMN "exchange_rate" DECIMAL(20,8),
  ADD COLUMN "exchange_rate_date" DATE,
  ADD COLUMN "snapshot" JSONB;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_total_minor_check" CHECK ("total_minor" >= 0);
-- A billing period is always the first day of a month.
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_period_check" CHECK ("period" IS NULL OR EXTRACT(DAY FROM "period") = 1);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_exchange_rate_check" CHECK ("exchange_rate" IS NULL OR "exchange_rate" > 0);

ALTER TABLE "invoice_items"
  ADD COLUMN "kind" "InvoiceItemKind" NOT NULL DEFAULT 'other',
  ADD COLUMN "amount_minor" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "source_key" TEXT,
  ADD COLUMN "snapshot" JSONB;
UPDATE "invoice_items" i SET "amount_minor" = ROUND(i."quantity" * i."unit_price" * CASE v."currency" WHEN 'USD' THEN 100 ELSE 1 END)::BIGINT
  FROM "invoices" v WHERE v."id" = i."invoice_id";

ALTER TABLE "meters" ADD COLUMN "installed_on" DATE, ADD COLUMN "removed_on" DATE;
ALTER TABLE "meters" ADD CONSTRAINT "meters_period_check" CHECK ("removed_on" IS NULL OR "installed_on" IS NULL OR "removed_on" >= "installed_on");
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_value_check" CHECK ("value" >= 0);
ALTER TABLE "utility_rates" ADD CONSTRAINT "utility_rates_unit_price_check" CHECK ("unit_price" >= 0);

CREATE TABLE "contract_fees" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "starts_on" DATE,
    "ends_on" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "contract_fees_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "contract_fees_amount_check" CHECK ("amount_minor" > 0)
);

CREATE TABLE "tenant_charges" (
    "id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "period" DATE NOT NULL,
    "kind" "ChargeKind" NOT NULL DEFAULT 'charge',
    "description" TEXT NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "approved_at" TIMESTAMP(3),
    "approved_by_id" TEXT,
    "invoice_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tenant_charges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tenant_charges_amount_check" CHECK ("amount_minor" > 0),
    CONSTRAINT "tenant_charges_period_check" CHECK (EXTRACT(DAY FROM "period") = 1)
);

CREATE INDEX "contract_fees_contract_id_idx" ON "contract_fees"("contract_id");
CREATE INDEX "tenant_charges_contract_id_period_idx" ON "tenant_charges"("contract_id", "period");
CREATE INDEX "tenant_charges_approved_by_id_idx" ON "tenant_charges"("approved_by_id");
CREATE INDEX "tenant_charges_invoice_id_idx" ON "tenant_charges"("invoice_id");
CREATE UNIQUE INDEX "invoice_items_invoice_id_source_key_key" ON "invoice_items"("invoice_id", "source_key");
CREATE INDEX "invoices_status_due_date_idx" ON "invoices"("status", "due_date");
-- One regular invoice per contract and month. PostgreSQL treats NULL periods
-- (adjustments) as distinct, so they are not limited.
CREATE UNIQUE INDEX "invoices_contract_id_period_key" ON "invoices"("contract_id", "period");

ALTER TABLE "contract_fees" ADD CONSTRAINT "contract_fees_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_charges" ADD CONSTRAINT "tenant_charges_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_charges" ADD CONSTRAINT "tenant_charges_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tenant_charges" ADD CONSTRAINT "tenant_charges_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Invoice numbers come from a sequence so concurrent runs never collide.
CREATE SEQUENCE "invoice_number_seq";
