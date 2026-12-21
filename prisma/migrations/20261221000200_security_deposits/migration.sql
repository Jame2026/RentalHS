-- How each security deposit was received and settled. Settlements are
-- append-only rows in integer minor units; corrections are linked reversals.

-- CreateEnum
CREATE TYPE "DepositTransactionType" AS ENUM ('applied', 'refunded', 'forfeited', 'voided');

-- AlterTable
ALTER TABLE "deposits" ADD COLUMN     "created_by" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "payment_method" "PaymentMethod",
ADD COLUMN     "reference_number" TEXT,
ADD COLUMN     "request_key" TEXT;

-- CreateTable
CREATE TABLE "deposit_transactions" (
    "id" TEXT NOT NULL,
    "deposit_id" TEXT NOT NULL,
    "type" "DepositTransactionType" NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "transaction_date" DATE NOT NULL,
    "invoice_id" TEXT,
    "payment_id" TEXT,
    "payment_method" "PaymentMethod",
    "reference_number" TEXT,
    "reason" TEXT,
    "reversal_of_id" TEXT,
    "request_key" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deposit_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "deposit_transactions_reversal_of_id_key" ON "deposit_transactions"("reversal_of_id");

-- CreateIndex
CREATE UNIQUE INDEX "deposit_transactions_request_key_key" ON "deposit_transactions"("request_key");

-- CreateIndex
CREATE INDEX "deposit_transactions_deposit_id_idx" ON "deposit_transactions"("deposit_id");

-- CreateIndex
CREATE INDEX "deposit_transactions_invoice_id_idx" ON "deposit_transactions"("invoice_id");

-- CreateIndex
CREATE INDEX "deposit_transactions_payment_id_idx" ON "deposit_transactions"("payment_id");

-- CreateIndex
CREATE INDEX "deposit_transactions_created_by_idx" ON "deposit_transactions"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_request_key_key" ON "deposits"("request_key");

-- CreateIndex
CREATE INDEX "deposits_received_at_idx" ON "deposits"("received_at");

-- CreateIndex
CREATE INDEX "deposits_created_by_idx" ON "deposits"("created_by");

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_transactions" ADD CONSTRAINT "deposit_transactions_deposit_id_fkey" FOREIGN KEY ("deposit_id") REFERENCES "deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_transactions" ADD CONSTRAINT "deposit_transactions_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_transactions" ADD CONSTRAINT "deposit_transactions_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_transactions" ADD CONSTRAINT "deposit_transactions_reversal_of_id_fkey" FOREIGN KEY ("reversal_of_id") REFERENCES "deposit_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_transactions" ADD CONSTRAINT "deposit_transactions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A held deposit cannot be paid in, or paid back, out of a deposit.
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_method_check" CHECK ("payment_method" IS NULL OR "payment_method" <> 'security_deposit');

ALTER TABLE "deposit_transactions"
  ADD CONSTRAINT "deposit_transactions_amount_check" CHECK ("amount_minor" > 0),
  ADD CONSTRAINT "deposit_transactions_applied_check" CHECK (("type" = 'applied') = ("invoice_id" IS NOT NULL) AND ("type" = 'applied') = ("payment_id" IS NOT NULL)),
  ADD CONSTRAINT "deposit_transactions_method_check" CHECK (("type" = 'refunded') = ("payment_method" IS NOT NULL) AND ("payment_method" IS NULL OR "payment_method" <> 'security_deposit')),
  ADD CONSTRAINT "deposit_transactions_reason_check" CHECK (("type" NOT IN ('forfeited', 'voided') AND "reversal_of_id" IS NULL) OR ("reason" IS NOT NULL AND btrim("reason") <> '')),
  ADD CONSTRAINT "deposit_transactions_reversal_check" CHECK ("reversal_of_id" IS NULL OR ("reversal_of_id" <> "id" AND "type" <> 'voided'));

-- Deposits already marked returned become fully refunded.
INSERT INTO "deposit_transactions" ("id", "deposit_id", "type", "amount_minor", "transaction_date", "payment_method", "reason")
SELECT 'returned-' || "id", "id", 'refunded',
  ("amount" * CASE WHEN "currency" = 'USD' THEN 100 ELSE 1 END)::bigint,
  ("returned_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date,
  'other', 'Returned before settlement history was kept'
FROM "deposits" WHERE "returned_at" IS NOT NULL;

CREATE FUNCTION "deposit_transactions_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'deposit_transactions is append-only; record a reversal instead'
    USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER "deposit_transactions_no_update_delete"
  BEFORE UPDATE OR DELETE ON "deposit_transactions"
  FOR EACH ROW EXECUTE FUNCTION "deposit_transactions_append_only"();
CREATE TRIGGER "deposit_transactions_no_truncate"
  BEFORE TRUNCATE ON "deposit_transactions"
  FOR EACH STATEMENT EXECUTE FUNCTION "deposit_transactions_append_only"();
