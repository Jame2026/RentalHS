-- A contract's own electricity and water rates can be in riel while its rent
-- is in dollars. Empty means the contract currency, so existing rows stay as
-- they are.
ALTER TABLE "contracts"
  ADD COLUMN "electricity_rate_currency" "Currency",
  ADD COLUMN "water_rate_currency" "Currency";
