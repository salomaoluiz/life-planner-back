-- Spec 160: settlements between split groups of a trip, plus the two system categories (excluded from totals).
CREATE TYPE "TripSettlementKind" AS ENUM ('PAYMENT', 'WAIVED');
CREATE TYPE "TripSettlementFinanceMode" AS ENUM ('CREATE', 'LINK', 'NONE');

INSERT INTO "financial_categories"
  ("id", "name", "icon", "icon_color", "type", "parent_id", "depth_level", "owner", "owner_id", "system_key", "exclude_from_totals", "created_at", "updated_at")
VALUES
  ('00000000-0000-4000-8000-00000000000c', 'Trip settlement', 'swap-horizontal', '#8A93A3', 'INCOME', NULL, 0, NULL, NULL, 'TRIP_SETTLEMENT_IN', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-00000000000d', 'Trip settlement', 'swap-horizontal', '#8A93A3', 'EXPENSE', NULL, 0, NULL, NULL, 'TRIP_SETTLEMENT_OUT', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

CREATE TABLE "trip_settlements" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "kind" "TripSettlementKind" NOT NULL,
    "from_household" BOOLEAN NOT NULL DEFAULT false,
    "from_traveler_ids" TEXT[],
    "to_household" BOOLEAN NOT NULL DEFAULT false,
    "to_traveler_ids" TEXT[],
    "amount" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "fx_rate" DECIMAL(18,8),
    "fx_rate_source" TEXT,
    "amount_brl" BIGINT NOT NULL,
    "date" DATE NOT NULL,
    "note" VARCHAR(200),
    "finance_mode" "TripSettlementFinanceMode" NOT NULL,
    "transaction_id" TEXT,
    "linked_previous_category_id" TEXT,
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_settlements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_settlements_amount_check" CHECK ("amount" > 0 AND "amount_brl" > 0),
    CONSTRAINT "trip_settlements_from_check" CHECK ("from_household" OR cardinality("from_traveler_ids") > 0),
    CONSTRAINT "trip_settlements_to_check" CHECK ("to_household" OR cardinality("to_traveler_ids") > 0),
    CONSTRAINT "trip_settlements_currency_check" CHECK (("currency" = 'BRL') = ("fx_rate" IS NULL)),
    CONSTRAINT "trip_settlements_fx_source_check" CHECK ("fx_rate_source" IS NULL OR "fx_rate_source" IN ('AWESOMEAPI', 'PTAX', 'MANUAL')),
    CONSTRAINT "trip_settlements_waived_check" CHECK ("kind" <> 'WAIVED' OR "finance_mode" = 'NONE')
);
CREATE INDEX "trip_settlements_trip_id_date_id_idx" ON "trip_settlements"("trip_id", "date" DESC, "id");
CREATE UNIQUE INDEX "trip_settlements_transaction_id_key" ON "trip_settlements"("transaction_id") WHERE "transaction_id" IS NOT NULL;

ALTER TABLE "trip_settlements" ADD CONSTRAINT "trip_settlements_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_settlements" ADD CONSTRAINT "trip_settlements_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "financial_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_settlements" ADD CONSTRAINT "trip_settlements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_settlements" ADD CONSTRAINT "trip_settlements_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
