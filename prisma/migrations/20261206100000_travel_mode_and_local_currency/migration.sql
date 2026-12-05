-- Spec 145: travel mode flag per traveler and local-currency (estimated) columns on transactions.
ALTER TABLE "trip_travelers" ADD COLUMN "travel_mode_off" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "financial_transactions"
  ADD COLUMN "original_amount" INTEGER,
  ADD COLUMN "original_currency" VARCHAR(3),
  ADD COLUMN "fx_rate" DECIMAL(14,6),
  ADD COLUMN "fx_rate_source" TEXT,
  ADD COLUMN "amount_estimated" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "financial_transactions"
  ADD CONSTRAINT "financial_transactions_local_amount_check"
  CHECK (
    (original_amount IS NULL AND original_currency IS NULL AND fx_rate IS NULL AND fx_rate_source IS NULL)
    OR (original_amount IS NOT NULL AND original_currency IS NOT NULL AND fx_rate IS NOT NULL AND fx_rate_source IS NOT NULL)
  ),
  ADD CONSTRAINT "financial_transactions_estimated_check"
  CHECK (amount_estimated = false OR original_amount IS NOT NULL),
  ADD CONSTRAINT "financial_transactions_local_not_projected_check"
  CHECK (original_amount IS NULL OR projected = false);

CREATE INDEX "financial_transactions_trip_estimated_idx"
  ON "financial_transactions" ("trip_id", "date", "id") WHERE amount_estimated;
