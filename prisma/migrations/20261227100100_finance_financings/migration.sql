-- Spec 167: financings (SAC), their fees and events, the payment link on transactions and the inbox link.
CREATE TYPE "FinancingRateUnit" AS ENUM ('MONTH', 'YEAR');
CREATE TYPE "FinancingAmortizationMode" AS ENUM ('REDUCE_INSTALLMENT', 'REDUCE_TERM');
CREATE TYPE "FinancingEventKind" AS ENUM ('EXTRA_PAYMENT', 'BALANCE_ADJUSTMENT', 'TERM_CHANGE');

CREATE TABLE "financial_financings" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "icon" VARCHAR(60),
    "color" VARCHAR(9),
    "principal" BIGINT NOT NULL,
    "start_month" DATE NOT NULL,
    "rate_value" DECIMAL(9,4) NOT NULL,
    "rate_unit" "FinancingRateUnit" NOT NULL,
    "installments" INTEGER NOT NULL,
    "amortization_mode" "FinancingAmortizationMode" NOT NULL DEFAULT 'REDUCE_INSTALLMENT',
    "payment_day" INTEGER NOT NULL,
    "account_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'BRL',
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(6),
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "financial_financings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "financial_financings_principal_check" CHECK ("principal" > 0),
    CONSTRAINT "financial_financings_installments_check" CHECK ("installments" BETWEEN 1 AND 600),
    CONSTRAINT "financial_financings_payment_day_check" CHECK ("payment_day" BETWEEN 1 AND 31),
    CONSTRAINT "financial_financings_rate_check" CHECK ("rate_value" >= 0),
    CONSTRAINT "financial_financings_notes_check" CHECK ("notes" IS NULL OR char_length("notes") <= 1000)
);
CREATE INDEX "financial_financings_owner_owner_id_archived_at_idx" ON "financial_financings"("owner", "owner_id", "archived_at");

CREATE TABLE "financial_financing_fees" (
    "id" TEXT NOT NULL,
    "financing_id" TEXT NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "amount" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "financial_financing_fees_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "financial_financing_fees_amount_check" CHECK ("amount" > 0)
);
CREATE INDEX "financial_financing_fees_financing_id_idx" ON "financial_financing_fees"("financing_id");

CREATE TABLE "financial_financing_events" (
    "id" TEXT NOT NULL,
    "financing_id" TEXT NOT NULL,
    "kind" "FinancingEventKind" NOT NULL,
    "date" DATE NOT NULL,
    "transaction_id" TEXT,
    "mode" "FinancingAmortizationMode",
    "balance" BIGINT,
    "installments" INTEGER,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "financial_financing_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "financial_financing_events_kind_check" CHECK (
      ("kind" = 'EXTRA_PAYMENT' AND "transaction_id" IS NOT NULL AND "mode" IS NOT NULL AND "balance" IS NULL AND "installments" IS NULL)
      OR ("kind" = 'BALANCE_ADJUSTMENT' AND "transaction_id" IS NULL AND "balance" IS NOT NULL AND "balance" >= 0 AND "installments" IS NULL)
      OR ("kind" = 'TERM_CHANGE' AND "transaction_id" IS NULL AND "installments" BETWEEN 1 AND 600 AND "balance" IS NULL)
    )
);
CREATE UNIQUE INDEX "financial_financing_events_transaction_id_key" ON "financial_financing_events"("transaction_id");
CREATE INDEX "financial_financing_events_financing_id_date_idx" ON "financial_financing_events"("financing_id", "date");

ALTER TABLE "financial_financings" ADD CONSTRAINT "financial_financings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "financial_financings" ADD CONSTRAINT "financial_financings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "financial_financing_fees" ADD CONSTRAINT "financial_financing_fees_financing_id_fkey" FOREIGN KEY ("financing_id") REFERENCES "financial_financings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "financial_financing_events" ADD CONSTRAINT "financial_financing_events_financing_id_fkey" FOREIGN KEY ("financing_id") REFERENCES "financial_financings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "financial_financing_events" ADD CONSTRAINT "financial_financing_events_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "financial_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "financial_transactions" ADD COLUMN "financing_id" TEXT;
ALTER TABLE "financial_transactions" ADD COLUMN "financing_month" DATE;
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_financing_month_check" CHECK ("financing_month" IS NULL OR "financing_id" IS NOT NULL);
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_financing_id_fkey" FOREIGN KEY ("financing_id") REFERENCES "financial_financings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "financial_transactions_financing_idx" ON "financial_transactions"("financing_id", "financing_month") WHERE "financing_id" IS NOT NULL;

ALTER TABLE "finance_inbox_items" ADD COLUMN "financing_id" TEXT;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_financing_id_fkey" FOREIGN KEY ("financing_id") REFERENCES "financial_financings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- One item per financing and month (spec 167 FR 13).
CREATE UNIQUE INDEX "finance_inbox_items_financing_month_key" ON "finance_inbox_items"("financing_id", "month") WHERE "source" = 'FINANCING';

-- 092: financing writes bump the owner version. Fees and events have no owner columns: they bump through the financing.
CREATE CONSTRAINT TRIGGER "financial_financings_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "financial_financings" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_direct"();

CREATE FUNCTION "finance_bump_financing_child"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT "owner", "owner_id" FROM "financial_financings" WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."financing_id" ELSE NEW."financing_id" END LOOP
    PERFORM "finance_bump_owner"(r."owner", r."owner_id");
  END LOOP;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER "financial_financing_fees_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "financial_financing_fees" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_financing_child"();
CREATE CONSTRAINT TRIGGER "financial_financing_events_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "financial_financing_events" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_financing_child"();
