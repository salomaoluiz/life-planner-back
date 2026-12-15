-- Spec 159: split of a trip's expenses between travelers. Additive.
CREATE TYPE "TripShareDefaultRule" AS ENUM ('EQUAL_ALL', 'NONE');
CREATE TYPE "TripShareState" AS ENUM ('SHARED', 'OURS');
CREATE TYPE "TripShareMode" AS ENUM ('EQUAL', 'WEIGHTS', 'AMOUNTS');
CREATE TYPE "TripShareTargetKind" AS ENUM ('TRANSACTION', 'INSTALLMENT_PLAN', 'RECURRENCE', 'SPLIT', 'GUEST_EXPENSE');

CREATE TABLE "trip_split_settings" (
    "trip_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "default_rule" "TripShareDefaultRule" NOT NULL DEFAULT 'EQUAL_ALL',
    "updated_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_split_settings_pkey" PRIMARY KEY ("trip_id")
);

CREATE TABLE "trip_split_groups" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_split_groups_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "trip_split_groups_trip_id_position_idx" ON "trip_split_groups"("trip_id", "position");

ALTER TABLE "trip_travelers" ADD COLUMN "split_group_id" TEXT;
CREATE INDEX "trip_travelers_split_group_id_idx" ON "trip_travelers"("split_group_id");

CREATE TABLE "trip_guest_expenses" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "paid_by_traveler_id" TEXT NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "fx_rate" DECIMAL(18,8),
    "fx_rate_source" TEXT,
    "amount_brl" BIGINT NOT NULL,
    "date" DATE NOT NULL,
    "category_id" TEXT,
    "notes" VARCHAR(500),
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_guest_expenses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_guest_expenses_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "trip_guest_expenses_currency_check" CHECK (("currency" = 'BRL') = ("fx_rate" IS NULL)),
    CONSTRAINT "trip_guest_expenses_fx_source_check" CHECK ("fx_rate_source" IS NULL OR "fx_rate_source" IN ('AWESOMEAPI', 'PTAX', 'MANUAL'))
);
CREATE INDEX "trip_guest_expenses_trip_id_date_id_idx" ON "trip_guest_expenses"("trip_id", "date" DESC, "id");

CREATE TABLE "trip_expense_shares" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "target_kind" "TripShareTargetKind" NOT NULL,
    "transaction_id" TEXT,
    "installment_plan_id" TEXT,
    "recurrence_id" TEXT,
    "split_id" TEXT,
    "guest_expense_id" TEXT,
    "state" "TripShareState" NOT NULL,
    "mode" "TripShareMode",
    "updated_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_expense_shares_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_expense_shares_target_check" CHECK (
      (("target_kind" = 'TRANSACTION') AND "transaction_id" IS NOT NULL AND "installment_plan_id" IS NULL AND "recurrence_id" IS NULL AND "split_id" IS NULL AND "guest_expense_id" IS NULL)
      OR (("target_kind" = 'INSTALLMENT_PLAN') AND "installment_plan_id" IS NOT NULL AND "transaction_id" IS NULL AND "recurrence_id" IS NULL AND "split_id" IS NULL AND "guest_expense_id" IS NULL)
      OR (("target_kind" = 'RECURRENCE') AND "recurrence_id" IS NOT NULL AND "transaction_id" IS NULL AND "installment_plan_id" IS NULL AND "split_id" IS NULL AND "guest_expense_id" IS NULL)
      OR (("target_kind" = 'SPLIT') AND "split_id" IS NOT NULL AND "transaction_id" IS NULL AND "installment_plan_id" IS NULL AND "recurrence_id" IS NULL AND "guest_expense_id" IS NULL)
      OR (("target_kind" = 'GUEST_EXPENSE') AND "guest_expense_id" IS NOT NULL AND "transaction_id" IS NULL AND "installment_plan_id" IS NULL AND "recurrence_id" IS NULL AND "split_id" IS NULL)
    ),
    CONSTRAINT "trip_expense_shares_mode_check" CHECK (("state" = 'SHARED') = ("mode" IS NOT NULL))
);
CREATE INDEX "trip_expense_shares_trip_id_idx" ON "trip_expense_shares"("trip_id");
CREATE UNIQUE INDEX "trip_expense_shares_guest_expense_id_key" ON "trip_expense_shares"("guest_expense_id");
CREATE UNIQUE INDEX "trip_expense_shares_trip_transaction_key" ON "trip_expense_shares"("trip_id", "transaction_id") WHERE "transaction_id" IS NOT NULL;
CREATE UNIQUE INDEX "trip_expense_shares_trip_plan_key" ON "trip_expense_shares"("trip_id", "installment_plan_id") WHERE "installment_plan_id" IS NOT NULL;
CREATE UNIQUE INDEX "trip_expense_shares_trip_recurrence_key" ON "trip_expense_shares"("trip_id", "recurrence_id") WHERE "recurrence_id" IS NOT NULL;
CREATE UNIQUE INDEX "trip_expense_shares_trip_split_key" ON "trip_expense_shares"("trip_id", "split_id") WHERE "split_id" IS NOT NULL;

CREATE TABLE "trip_expense_share_people" (
    "share_id" TEXT NOT NULL,
    "traveler_id" TEXT NOT NULL,
    "weight" DECIMAL(5,3),
    "amount" BIGINT,
    CONSTRAINT "trip_expense_share_people_pkey" PRIMARY KEY ("share_id", "traveler_id")
);
CREATE INDEX "trip_expense_share_people_traveler_id_idx" ON "trip_expense_share_people"("traveler_id");

ALTER TABLE "trip_split_settings" ADD CONSTRAINT "trip_split_settings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_split_settings" ADD CONSTRAINT "trip_split_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_split_groups" ADD CONSTRAINT "trip_split_groups_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_travelers" ADD CONSTRAINT "trip_travelers_split_group_id_fkey" FOREIGN KEY ("split_group_id") REFERENCES "trip_split_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_guest_expenses" ADD CONSTRAINT "trip_guest_expenses_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_guest_expenses" ADD CONSTRAINT "trip_guest_expenses_paid_by_traveler_id_fkey" FOREIGN KEY ("paid_by_traveler_id") REFERENCES "trip_travelers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trip_guest_expenses" ADD CONSTRAINT "trip_guest_expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_guest_expenses" ADD CONSTRAINT "trip_guest_expenses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_guest_expenses" ADD CONSTRAINT "trip_guest_expenses_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_guest_expense_id_fkey" FOREIGN KEY ("guest_expense_id") REFERENCES "trip_guest_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Cross-module references into finance (cascade, no Prisma relation): a finance delete never leaves a dangling share.
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "financial_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_installment_plan_id_fkey" FOREIGN KEY ("installment_plan_id") REFERENCES "financial_installment_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "financial_recurrences"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_split_id_fkey" FOREIGN KEY ("split_id") REFERENCES "financial_splits"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_share_people" ADD CONSTRAINT "trip_expense_share_people_share_id_fkey" FOREIGN KEY ("share_id") REFERENCES "trip_expense_shares"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_expense_share_people" ADD CONSTRAINT "trip_expense_share_people_traveler_id_fkey" FOREIGN KEY ("traveler_id") REFERENCES "trip_travelers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
