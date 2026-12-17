-- Spec 165: the "To record" inbox, monthly reinvestment settings, scoped API tokens and the inbox ETag versions.
CREATE TYPE "FinanceInboxSource" AS ENUM ('REINVESTMENT', 'API');
CREATE TYPE "FinanceInboxKind" AS ENUM ('EXPENSE', 'INCOME');
CREATE TYPE "FinanceInboxStatus" AS ENUM ('OPEN', 'RECORDED', 'DISCARDED');
CREATE TYPE "ApiTokenScope" AS ENUM ('FINANCE_INBOX_CREATE');

CREATE TABLE "finance_inbox_items" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "source" "FinanceInboxSource" NOT NULL,
    "kind" "FinanceInboxKind" NOT NULL,
    "description" VARCHAR(120) NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'BRL',
    "date" DATE NOT NULL,
    "month" DATE,
    "category_id" TEXT,
    "account_id" TEXT,
    "credit_card_id" TEXT,
    "source_text" VARCHAR(100),
    "token_id" TEXT,
    "status" "FinanceInboxStatus" NOT NULL DEFAULT 'OPEN',
    "discarded_amount" INTEGER,
    "transaction_id" TEXT,
    "dedup_key" TEXT,
    "missing_fx_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT,
    "recorded_by" TEXT,
    "recorded_at" TIMESTAMPTZ(6),
    "discarded_by" TEXT,
    "discarded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "finance_inbox_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "finance_inbox_items_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "finance_inbox_items_source_target_check" CHECK (NOT ("account_id" IS NOT NULL AND "credit_card_id" IS NOT NULL))
);
CREATE UNIQUE INDEX "finance_inbox_items_transaction_id_key" ON "finance_inbox_items"("transaction_id");
CREATE INDEX "finance_inbox_items_owner_owner_id_status_date_idx" ON "finance_inbox_items"("owner", "owner_id", "status", "date");
CREATE INDEX "finance_inbox_items_token_id_dedup_key_created_at_idx" ON "finance_inbox_items"("token_id", "dedup_key", "created_at");
-- One OPEN REINVESTMENT item per owner and month (the top-up of a recorded month is created after the recorded one).
CREATE UNIQUE INDEX "finance_inbox_items_open_reinvestment_key" ON "finance_inbox_items"("owner", "owner_id", "month") WHERE "source" = 'REINVESTMENT' AND "status" = 'OPEN';

CREATE TABLE "investment_reinvestment_settings" (
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "category_id" TEXT,
    "account_id" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "investment_reinvestment_settings_pkey" PRIMARY KEY ("owner", "owner_id")
);

CREATE TABLE "api_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "scope" "ApiTokenScope" NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "prefix" VARCHAR(8) NOT NULL,
    "expires_at" TIMESTAMPTZ(6),
    "last_used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "api_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "api_tokens_token_hash_key" ON "api_tokens"("token_hash");
CREATE INDEX "api_tokens_user_id_idx" ON "api_tokens"("user_id");

CREATE TABLE "finance_inbox_versions" (
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "version" BIGINT NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "finance_inbox_versions_pkey" PRIMARY KEY ("owner", "owner_id")
);

ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "financial_credit_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "api_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "financial_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "investment_reinvestment_settings" ADD CONSTRAINT "investment_reinvestment_settings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "investment_reinvestment_settings" ADD CONSTRAINT "investment_reinvestment_settings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Inbox reads have their own ETag: bumped at most once per transaction and owner by this deferred trigger, never by
-- the finance_owner_versions triggers, so inbox writes do not revalidate the other finance lists.
CREATE FUNCTION "finance_inbox_bump_owner"(o "OwnerType", oid TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  k TEXT;
  seen TEXT;
BEGIN
  IF o IS NULL OR oid IS NULL THEN
    RETURN;
  END IF;

  k := '|' || o::text || ':' || oid || '|';
  seen := COALESCE(current_setting('lp.finance_inbox_bumped', true), '');

  IF position(k IN seen) > 0 THEN
    RETURN;
  END IF;

  PERFORM set_config('lp.finance_inbox_bumped', seen || k, true);

  INSERT INTO "finance_inbox_versions" ("owner", "owner_id")
  VALUES (o, oid)
  ON CONFLICT ("owner", "owner_id")
  DO UPDATE SET "version" = "finance_inbox_versions"."version" + 1, "updated_at" = now();
END
$$;

CREATE FUNCTION "finance_bump_inbox"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    PERFORM "finance_inbox_bump_owner"(OLD."owner", OLD."owner_id");
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM "finance_inbox_bump_owner"(NEW."owner", NEW."owner_id");
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER "finance_inbox_items_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "finance_inbox_items" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_inbox"();
