-- Spec 161: one savings goal per trip and its sources (accounts and investments). No backfill.
CREATE TYPE "TripSavingsSourceKind" AS ENUM ('ACCOUNT', 'ASSET');

CREATE TABLE "trip_savings_goals" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "follow_budget" BOOLEAN NOT NULL DEFAULT false,
    "target_amount" BIGINT,
    "deadline" DATE NOT NULL,
    "transfer_recurrence_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_savings_goals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_savings_goals_target_check" CHECK ("target_amount" IS NULL OR "target_amount" > 0),
    CONSTRAINT "trip_savings_goals_target_required_check" CHECK ("follow_budget" OR "target_amount" IS NOT NULL)
);
CREATE UNIQUE INDEX "trip_savings_goals_trip_id_key" ON "trip_savings_goals"("trip_id");

CREATE TABLE "trip_savings_goal_sources" (
    "id" TEXT NOT NULL,
    "goal_id" TEXT NOT NULL,
    "kind" "TripSavingsSourceKind" NOT NULL,
    "account_id" TEXT,
    "asset_id" TEXT,
    "cap_amount" BIGINT,
    "position" INTEGER NOT NULL,
    CONSTRAINT "trip_savings_goal_sources_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_savings_goal_sources_cap_check" CHECK ("cap_amount" IS NULL OR "cap_amount" > 0),
    CONSTRAINT "trip_savings_goal_sources_kind_check" CHECK (
      ("kind" = 'ACCOUNT' AND "account_id" IS NOT NULL AND "asset_id" IS NULL)
      OR ("kind" = 'ASSET' AND "asset_id" IS NOT NULL AND "account_id" IS NULL)
    )
);
CREATE UNIQUE INDEX "trip_savings_goal_sources_goal_account_key" ON "trip_savings_goal_sources"("goal_id", "account_id") WHERE "account_id" IS NOT NULL;
CREATE UNIQUE INDEX "trip_savings_goal_sources_goal_asset_key" ON "trip_savings_goal_sources"("goal_id", "asset_id") WHERE "asset_id" IS NOT NULL;
CREATE INDEX "trip_savings_goal_sources_account_id_idx" ON "trip_savings_goal_sources"("account_id");
CREATE INDEX "trip_savings_goal_sources_asset_id_idx" ON "trip_savings_goal_sources"("asset_id");

ALTER TABLE "trip_savings_goals" ADD CONSTRAINT "trip_savings_goals_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_savings_goals" ADD CONSTRAINT "trip_savings_goals_transfer_recurrence_id_fkey" FOREIGN KEY ("transfer_recurrence_id") REFERENCES "financial_recurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_savings_goals" ADD CONSTRAINT "trip_savings_goals_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_savings_goal_sources" ADD CONSTRAINT "trip_savings_goal_sources_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "trip_savings_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_savings_goal_sources" ADD CONSTRAINT "trip_savings_goal_sources_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_savings_goal_sources" ADD CONSTRAINT "trip_savings_goal_sources_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "investment_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
