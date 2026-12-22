-- Spec 168: savings goals, their sources and monthly rows, and the goal link of the inbox items.
CREATE TYPE "FinanceGoalSourceKind" AS ENUM ('ACCOUNT', 'ASSET');
CREATE TYPE "FinanceGoalSourceMode" AS ENUM ('WHOLE_BALANCE', 'SINCE_START');

CREATE TABLE "finance_goals" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "icon" VARCHAR(60),
    "color" VARCHAR(9),
    "target" BIGINT NOT NULL,
    "deadline_month" DATE NOT NULL,
    "origin_account_id" TEXT,
    "item_day" INTEGER NOT NULL DEFAULT 1,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'BRL',
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(6),
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "finance_goals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "finance_goals_target_check" CHECK ("target" > 0),
    CONSTRAINT "finance_goals_item_day_check" CHECK ("item_day" BETWEEN 1 AND 31),
    CONSTRAINT "finance_goals_notes_check" CHECK ("notes" IS NULL OR char_length("notes") <= 1000)
);
CREATE INDEX "finance_goals_owner_owner_id_archived_at_idx" ON "finance_goals"("owner", "owner_id", "archived_at");
-- FR 1: the name is unique per owner among the non-archived goals, ignoring case and accents.
CREATE UNIQUE INDEX "finance_goals_owner_name_key" ON "finance_goals"("owner", "owner_id", lower(immutable_unaccent("name"))) WHERE "archived_at" IS NULL;

CREATE TABLE "finance_goal_sources" (
    "id" TEXT NOT NULL,
    "goal_id" TEXT NOT NULL,
    "kind" "FinanceGoalSourceKind" NOT NULL,
    "account_id" TEXT,
    "asset_id" TEXT,
    "mode" "FinanceGoalSourceMode" NOT NULL DEFAULT 'WHOLE_BALANCE',
    "baseline" BIGINT,
    "baseline_at" TIMESTAMPTZ(6),
    "cap" BIGINT,
    "position" INTEGER NOT NULL,
    CONSTRAINT "finance_goal_sources_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "finance_goal_sources_kind_check" CHECK (
      ("kind" = 'ACCOUNT' AND "account_id" IS NOT NULL AND "asset_id" IS NULL)
      OR ("kind" = 'ASSET' AND "asset_id" IS NOT NULL AND "account_id" IS NULL)
    ),
    CONSTRAINT "finance_goal_sources_asset_mode_check" CHECK ("kind" = 'ACCOUNT' OR "mode" = 'WHOLE_BALANCE'),
    CONSTRAINT "finance_goal_sources_baseline_check" CHECK (("baseline" IS NOT NULL) = ("mode" = 'SINCE_START')),
    CONSTRAINT "finance_goal_sources_cap_check" CHECK ("cap" IS NULL OR "cap" > 0)
);
CREATE UNIQUE INDEX "finance_goal_sources_goal_id_account_id_key" ON "finance_goal_sources"("goal_id", "account_id");
CREATE UNIQUE INDEX "finance_goal_sources_goal_id_asset_id_key" ON "finance_goal_sources"("goal_id", "asset_id");
CREATE INDEX "finance_goal_sources_account_id_idx" ON "finance_goal_sources"("account_id");
CREATE INDEX "finance_goal_sources_asset_id_idx" ON "finance_goal_sources"("asset_id");

CREATE TABLE "finance_goal_months" (
    "goal_id" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "needed" BIGINT NOT NULL,
    "saved_at_start" BIGINT NOT NULL,
    "came_in" BIGINT,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "finance_goal_months_pkey" PRIMARY KEY ("goal_id", "month")
);

ALTER TABLE "finance_goals" ADD CONSTRAINT "finance_goals_origin_account_id_fkey" FOREIGN KEY ("origin_account_id") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "finance_goal_sources" ADD CONSTRAINT "finance_goal_sources_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "finance_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "finance_goal_sources" ADD CONSTRAINT "finance_goal_sources_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "finance_goal_sources" ADD CONSTRAINT "finance_goal_sources_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "investment_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "finance_goal_months" ADD CONSTRAINT "finance_goal_months_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "finance_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "finance_inbox_items" ADD COLUMN "goal_id" TEXT;
ALTER TABLE "finance_inbox_items" ADD COLUMN "to_account_id" TEXT;
ALTER TABLE "finance_inbox_items" ADD COLUMN "asset_id" TEXT;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "finance_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- A TRANSFER item whose destination account is deleted goes with it (an open TRANSFER item needs a destination, FR 6).
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_to_account_id_fkey" FOREIGN KEY ("to_account_id") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "investment_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "finance_inbox_items" ADD CONSTRAINT "finance_inbox_items_transfer_check" CHECK ("kind" <> 'TRANSFER' OR "to_account_id" IS NOT NULL OR "status" <> 'OPEN');
-- One item per goal and month (spec 168 FR 14).
CREATE UNIQUE INDEX "finance_inbox_items_goal_month_key" ON "finance_inbox_items"("goal_id", "month") WHERE "source" = 'GOAL';

-- 092: goal writes bump the owner version. Sources and months have no owner columns: they bump through the goal.
CREATE CONSTRAINT TRIGGER "finance_goals_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "finance_goals" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_direct"();

CREATE FUNCTION "finance_bump_goal_child"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT "owner", "owner_id" FROM "finance_goals" WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."goal_id" ELSE NEW."goal_id" END LOOP
    PERFORM "finance_bump_owner"(r."owner", r."owner_id");
  END LOOP;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER "finance_goal_sources_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "finance_goal_sources" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_goal_child"();
CREATE CONSTRAINT TRIGGER "finance_goal_months_bump_version" AFTER INSERT OR UPDATE OR DELETE ON "finance_goal_months" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_goal_child"();
