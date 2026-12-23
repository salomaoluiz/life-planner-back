-- Spec 171: financing by a fixed installment amount. Additive: existing rows become SAC with a null amount.
CREATE TYPE "FinancingTermKind" AS ENUM ('SAC', 'FIXED_INSTALLMENT');

ALTER TABLE "financial_financings" ADD COLUMN "term_kind" "FinancingTermKind" NOT NULL DEFAULT 'SAC';
ALTER TABLE "financial_financings" ADD COLUMN "installment_amount" BIGINT;
ALTER TABLE "financial_financings" ADD CONSTRAINT "financial_financings_term_kind_check" CHECK (
  ("term_kind" = 'SAC' AND "installment_amount" IS NULL)
  OR ("term_kind" = 'FIXED_INSTALLMENT' AND "installment_amount" > 0)
);

ALTER TABLE "financial_financing_events" ADD COLUMN "installment_amount" BIGINT;
ALTER TABLE "financial_financing_events" DROP CONSTRAINT "financial_financing_events_kind_check";
ALTER TABLE "financial_financing_events" ADD CONSTRAINT "financial_financing_events_kind_check" CHECK (
  ("kind" = 'EXTRA_PAYMENT' AND "transaction_id" IS NOT NULL AND "mode" IS NOT NULL AND "balance" IS NULL AND "installments" IS NULL AND "installment_amount" IS NULL)
  OR ("kind" = 'BALANCE_ADJUSTMENT' AND "transaction_id" IS NULL AND "balance" IS NOT NULL AND "balance" >= 0 AND "installments" IS NULL AND "installment_amount" IS NULL)
  OR ("kind" = 'TERM_CHANGE' AND "transaction_id" IS NULL AND "installments" BETWEEN 1 AND 600 AND "balance" IS NULL AND "installment_amount" IS NULL)
  OR ("kind" = 'PAYMENT_CHANGE' AND "transaction_id" IS NULL AND "installment_amount" > 0 AND "balance" IS NULL AND "installments" IS NULL)
);
