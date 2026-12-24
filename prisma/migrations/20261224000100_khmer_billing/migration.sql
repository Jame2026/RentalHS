-- Names in Khmer, language choices, exchange rates for each business, and
-- payments received in the other currency. Existing rows stay as they are.
BEGIN;

ALTER TABLE "properties" ADD COLUMN "name_km" TEXT;
ALTER TABLE "tenants" ADD COLUMN "name_km" TEXT;

CREATE TYPE "DocumentLanguage" AS ENUM ('en', 'km', 'both');
ALTER TABLE "tenants" ADD COLUMN "language" "DocumentLanguage" NOT NULL DEFAULT 'both';

ALTER TABLE "users" ADD COLUMN "locale" TEXT;
ALTER TABLE "users" ADD CONSTRAINT "users_locale_check" CHECK ("locale" IN ('en', 'km'));

-- A rate without a business is the default for every business.
ALTER TABLE "exchange_rates" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "exchange_rates_base_quote_effective_date_key";
CREATE UNIQUE INDEX "exchange_rates_organization_id_base_quote_effective_date_key"
  ON "exchange_rates"("organization_id", "base", "quote", "effective_date");
CREATE UNIQUE INDEX "exchange_rates_default_key"
  ON "exchange_rates"("base", "quote", "effective_date") WHERE "organization_id" IS NULL;

-- What was handed over when it was not the invoice currency. "amount" keeps
-- the value in the invoice currency, at the rate saved on that invoice.
ALTER TABLE "payments"
  ADD COLUMN "received_minor" BIGINT,
  ADD COLUMN "received_currency" "Currency",
  ADD COLUMN "exchange_rate" DECIMAL(20,8);
ALTER TABLE "payments" ADD CONSTRAINT "payments_received_check" CHECK (
  ("received_minor" IS NULL AND "received_currency" IS NULL AND "exchange_rate" IS NULL)
  OR ("received_minor" IS NOT NULL AND "received_currency" IS NOT NULL AND "exchange_rate" IS NOT NULL
      AND "received_minor" > 0 AND "exchange_rate" > 0 AND "received_currency" <> "currency"));

COMMIT;
