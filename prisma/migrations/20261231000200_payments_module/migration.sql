-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'voided';

-- CreateEnum
CREATE TYPE "PaymentUseType" AS ENUM ('invoice', 'security_deposit', 'advance_payment');

-- AlterTable payments: add contract_id and void metadata, make reference non-unique
ALTER TABLE "payments"
  ADD COLUMN IF NOT EXISTS "contract_id" TEXT,
  ADD COLUMN IF NOT EXISTS "void_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "voided_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "voided_at" TIMESTAMP(3);

DROP INDEX IF EXISTS "payments_reference_key";
CREATE INDEX IF NOT EXISTS "payments_reference_idx" ON "payments"("reference");
CREATE INDEX IF NOT EXISTS "payments_contract_id_idx" ON "payments"("contract_id");
CREATE INDEX IF NOT EXISTS "payments_paid_at_idx" ON "payments"("paid_at");
CREATE INDEX IF NOT EXISTS "payments_status_idx" ON "payments"("status");

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_contract_id_fkey"
    FOREIGN KEY ("contract_id") REFERENCES "contracts"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_voided_by_id_fkey"
    FOREIGN KEY ("voided_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable payment_methods
CREATE TABLE "payment_methods" (
  "id" TEXT NOT NULL,
  "payment_id" TEXT NOT NULL,
  "method" "PaymentMethod" NOT NULL,
  "currency" "Currency" NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "amount_usd" DECIMAL(18,2) NOT NULL,
  "reference_no" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_methods_amount_positive_chk" CHECK ("amount" > 0),
  CONSTRAINT "payment_methods_amount_usd_positive_chk" CHECK ("amount_usd" > 0)
);

CREATE INDEX "payment_methods_payment_id_idx" ON "payment_methods"("payment_id");
CREATE INDEX "payment_methods_method_reference_no_idx" ON "payment_methods"("method", "reference_no");

ALTER TABLE "payment_methods"
  ADD CONSTRAINT "payment_methods_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable payment_allocations: replace composite PK with cuid id, support invoice / security_deposit / advance_payment
ALTER TABLE "payment_allocations"
  DROP CONSTRAINT IF EXISTS "payment_allocations_pkey",
  DROP CONSTRAINT IF EXISTS "payment_allocations_payment_id_fkey",
  DROP CONSTRAINT IF EXISTS "payment_allocations_invoice_id_fkey";

ALTER TABLE "payment_allocations"
  ADD COLUMN IF NOT EXISTS "id" TEXT,
  ADD COLUMN IF NOT EXISTS "use_type" "PaymentUseType" NOT NULL DEFAULT 'invoice',
  ADD COLUMN IF NOT EXISTS "deposit_id" TEXT,
  ADD COLUMN IF NOT EXISTS "applied_from_id" TEXT,
  ALTER COLUMN "invoice_id" DROP NOT NULL;

UPDATE "payment_allocations"
SET "id" = md5("payment_id" || ':' || COALESCE("invoice_id", '') || ':' || clock_timestamp()::text || ':' || random()::text)
WHERE "id" IS NULL;

ALTER TABLE "payment_allocations"
  ALTER COLUMN "id" SET NOT NULL,
  ADD CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id");

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_amount_positive_chk" CHECK ("amount" > 0),
  ADD CONSTRAINT "payment_allocations_target_chk" CHECK (
    ("use_type" = 'invoice' AND "invoice_id" IS NOT NULL AND "deposit_id" IS NULL) OR
    ("use_type" = 'security_deposit' AND "deposit_id" IS NOT NULL AND "invoice_id" IS NULL) OR
    ("use_type" = 'advance_payment' AND "invoice_id" IS NULL AND "deposit_id" IS NULL)
  );

CREATE INDEX IF NOT EXISTS "payment_allocations_payment_id_idx" ON "payment_allocations"("payment_id");
CREATE INDEX IF NOT EXISTS "payment_allocations_deposit_id_idx" ON "payment_allocations"("deposit_id");
CREATE INDEX IF NOT EXISTS "payment_allocations_applied_from_id_idx" ON "payment_allocations"("applied_from_id");

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_invoice_id_fkey"
    FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_deposit_id_fkey"
    FOREIGN KEY ("deposit_id") REFERENCES "deposits"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_applied_from_id_fkey"
    FOREIGN KEY ("applied_from_id") REFERENCES "payment_allocations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
