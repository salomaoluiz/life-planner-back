-- Spec 166 FR 12: default destination of an API token (an API item whose `source` matches nothing goes there).
ALTER TABLE "api_tokens" ADD COLUMN "default_account_id" TEXT;
ALTER TABLE "api_tokens" ADD COLUMN "default_credit_card_id" TEXT;
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_default_account_id_fkey" FOREIGN KEY ("default_account_id") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_default_credit_card_id_fkey" FOREIGN KEY ("default_credit_card_id") REFERENCES "financial_credit_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_default_destination_check" CHECK (NOT ("default_account_id" IS NOT NULL AND "default_credit_card_id" IS NOT NULL));

-- Spec 166 FR 6: open items per destination and date (the projected reads group by account / card).
CREATE INDEX "finance_inbox_items_open_account_idx" ON "finance_inbox_items" ("owner", "owner_id", "status", "account_id", "date") WHERE "status" = 'OPEN';
CREATE INDEX "finance_inbox_items_open_card_idx" ON "finance_inbox_items" ("owner", "owner_id", "status", "credit_card_id", "date") WHERE "status" = 'OPEN';

-- Spec 166 FR 23: inbox writes also bump the finance owner version (they now change projected numbers). The separate
-- inbox version trigger of spec 165 stays.
CREATE CONSTRAINT TRIGGER "finance_inbox_items_bump_owner_version" AFTER INSERT OR UPDATE OR DELETE ON "finance_inbox_items" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_direct"();
