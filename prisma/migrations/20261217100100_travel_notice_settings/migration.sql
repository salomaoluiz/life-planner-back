-- Spec 157: per-trip mute and the last notified budget state. Additive.
ALTER TABLE "trip_travelers" ADD COLUMN "notifications_muted" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "TripBudgetNoticeLevel" AS ENUM ('OK', 'WARNING', 'OVER');

CREATE TABLE "trip_budget_notice_states" (
    "trip_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "total_state" "TripBudgetNoticeLevel" NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trip_budget_notice_states_pkey" PRIMARY KEY ("trip_id", "user_id")
);

ALTER TABLE "trip_budget_notice_states" ADD CONSTRAINT "trip_budget_notice_states_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_budget_notice_states" ADD CONSTRAINT "trip_budget_notice_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
