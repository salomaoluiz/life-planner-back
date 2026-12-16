-- Spec 162: accounts marked as wallets of a trip and the optional currency plan with its rate alert. No backfill.
CREATE TABLE "trip_wallets" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "opening_rate" DECIMAL(14,6),
    "marked_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_wallets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_wallets_opening_rate_check" CHECK ("opening_rate" IS NULL OR "opening_rate" > 0)
);
CREATE UNIQUE INDEX "trip_wallets_trip_id_account_id_key" ON "trip_wallets"("trip_id", "account_id");
CREATE INDEX "trip_wallets_account_id_idx" ON "trip_wallets"("account_id");

CREATE TABLE "trip_currency_plans" (
    "trip_id" TEXT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "target_amount" INTEGER NOT NULL,
    "alert_rate" DECIMAL(14,6),
    "alert_last_sent_on" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_currency_plans_pkey" PRIMARY KEY ("trip_id"),
    CONSTRAINT "trip_currency_plans_target_check" CHECK ("target_amount" > 0),
    CONSTRAINT "trip_currency_plans_alert_check" CHECK ("alert_rate" IS NULL OR "alert_rate" > 0)
);
CREATE INDEX "trip_currency_plans_alert_idx" ON "trip_currency_plans"("currency") WHERE "alert_rate" IS NOT NULL;

ALTER TABLE "trip_wallets" ADD CONSTRAINT "trip_wallets_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_wallets" ADD CONSTRAINT "trip_wallets_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_wallets" ADD CONSTRAINT "trip_wallets_marked_by_fkey" FOREIGN KEY ("marked_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_currency_plans" ADD CONSTRAINT "trip_currency_plans_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_currency_plans" ADD CONSTRAINT "trip_currency_plans_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
