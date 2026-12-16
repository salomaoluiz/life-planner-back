-- Spec 163: closed-on date of a trip, leftover kept per wallet and the remembered IOF %. No backfill (closed_at is
-- computed on the next closing read).
ALTER TABLE "trips" ADD COLUMN "closed_at" TIMESTAMPTZ(6);
ALTER TABLE "trip_wallets" ADD COLUMN "leftover_kept_at" TIMESTAMPTZ(6), ADD COLUMN "leftover_kept_by" TEXT;
ALTER TABLE "trip_wallets" ADD CONSTRAINT "trip_wallets_leftover_kept_by_fkey" FOREIGN KEY ("leftover_kept_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_closing_preferences" (
    "user_id" TEXT NOT NULL,
    "iof_bp" INTEGER NOT NULL DEFAULT 350,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_closing_preferences_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "trip_closing_preferences_iof_bp_check" CHECK ("iof_bp" >= 0 AND "iof_bp" <= 2000)
);
ALTER TABLE "trip_closing_preferences" ADD CONSTRAINT "trip_closing_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
