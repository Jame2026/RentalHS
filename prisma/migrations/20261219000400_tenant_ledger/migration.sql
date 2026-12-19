-- Tenant account ledger and recorded payments. Ledger rows are append-only:
-- a trigger rejects UPDATE, DELETE and TRUNCATE, and corrections are new rows
-- linked through reversal_of_id. Money is in integer minor units.

CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'aba', 'acleda', 'wing', 'khqr', 'bank', 'other');
CREATE TYPE "LedgerEntryType" AS ENUM ('deposit_required', 'deposit_received', 'deposit_refund', 'deposit_release', 'advance_payment', 'rent', 'electricity', 'water', 'fee', 'additional_charge', 'penalty', 'discount', 'payment', 'refund', 'debit_adjustment', 'credit_adjustment', 'payment_reversal', 'invoice_reversal');

ALTER TABLE "payments"
  ADD COLUMN "method" "PaymentMethod" NOT NULL DEFAULT 'cash',
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "recorded_by_id" TEXT,
  ADD COLUMN "request_key" TEXT,
  ADD COLUMN "number" TEXT;
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amount" > 0);
CREATE UNIQUE INDEX "payments_request_key_key" ON "payments"("request_key");
CREATE UNIQUE INDEX "payments_number_key" ON "payments"("number");
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_amount_check" CHECK ("amount" > 0);

CREATE TABLE "tenant_ledger_entries" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "invoice_id" TEXT,
    "payment_id" TEXT,
    "deposit_id" TEXT,
    "transaction_type" "LedgerEntryType" NOT NULL,
    "transaction_date" DATE NOT NULL,
    "posting_sequence" BIGSERIAL NOT NULL,
    "description" TEXT NOT NULL,
    "details" JSONB,
    "reference_number" TEXT,
    "currency" "Currency" NOT NULL,
    "debit_minor" BIGINT NOT NULL DEFAULT 0,
    "credit_minor" BIGINT NOT NULL DEFAULT 0,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_line_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "reversal_of_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tenant_ledger_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tenant_ledger_entries_amounts_check" CHECK ("debit_minor" >= 0 AND "credit_minor" >= 0 AND (("debit_minor" > 0) <> ("credit_minor" > 0))),
    CONSTRAINT "tenant_ledger_entries_reversal_check" CHECK ("reversal_of_id" IS NULL OR "reversal_of_id" <> "id")
);

CREATE UNIQUE INDEX "tenant_ledger_entries_idempotency_key_key" ON "tenant_ledger_entries"("idempotency_key");
CREATE UNIQUE INDEX "tenant_ledger_entries_reversal_of_id_key" ON "tenant_ledger_entries"("reversal_of_id");
CREATE INDEX "tenant_ledger_entries_tenant_id_currency_transaction_date_p_idx" ON "tenant_ledger_entries"("tenant_id", "currency", "transaction_date", "posting_sequence");
CREATE INDEX "tenant_ledger_entries_property_id_idx" ON "tenant_ledger_entries"("property_id");
CREATE INDEX "tenant_ledger_entries_contract_id_idx" ON "tenant_ledger_entries"("contract_id");
CREATE INDEX "tenant_ledger_entries_invoice_id_idx" ON "tenant_ledger_entries"("invoice_id");
CREATE INDEX "tenant_ledger_entries_payment_id_idx" ON "tenant_ledger_entries"("payment_id");
CREATE INDEX "tenant_ledger_entries_deposit_id_idx" ON "tenant_ledger_entries"("deposit_id");
CREATE INDEX "tenant_ledger_entries_created_by_idx" ON "tenant_ledger_entries"("created_by");

ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_deposit_id_fkey" FOREIGN KEY ("deposit_id") REFERENCES "deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_reversal_of_id_fkey" FOREIGN KEY ("reversal_of_id") REFERENCES "tenant_ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_ledger_entries" ADD CONSTRAINT "tenant_ledger_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "tenant_ledger_entries_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tenant_ledger_entries is append-only; post a reversal instead'
    USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER "tenant_ledger_entries_no_update_delete"
  BEFORE UPDATE OR DELETE ON "tenant_ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION "tenant_ledger_entries_append_only"();
CREATE TRIGGER "tenant_ledger_entries_no_truncate"
  BEFORE TRUNCATE ON "tenant_ledger_entries"
  FOR EACH STATEMENT EXECUTE FUNCTION "tenant_ledger_entries_append_only"();

-- Receipt numbers come from a sequence so concurrent payments never collide.
CREATE SEQUENCE "receipt_number_seq";
CREATE SEQUENCE "payment_number_seq";
