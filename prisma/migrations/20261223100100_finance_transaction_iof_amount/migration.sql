-- Spec 163: the IOF embedded in the value of a confirmed estimate. No backfill (null for rows confirmed before).
ALTER TABLE "financial_transactions" ADD COLUMN "iof_amount" INTEGER;
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_iof_amount_range_check"
  CHECK ("iof_amount" IS NULL OR ("iof_amount" >= 0 AND "iof_amount" <= "value"));
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_iof_amount_confirmed_check"
  CHECK ("iof_amount" IS NULL OR ("original_amount" IS NOT NULL AND "amount_estimated" = false));
