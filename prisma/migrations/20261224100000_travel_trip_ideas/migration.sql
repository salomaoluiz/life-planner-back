-- Spec 164: trip ideas (status IDEA, no exact dates) with optional when, duration, estimate and note.
CREATE TYPE "TripEstimateMode" AS ENUM ('TOTAL', 'PER_PERSON');

ALTER TABLE "trips"
  ALTER COLUMN "start_date" DROP NOT NULL,
  ALTER COLUMN "end_date" DROP NOT NULL,
  ADD COLUMN "when_year" SMALLINT,
  ADD COLUMN "when_month" SMALLINT,
  ADD COLUMN "duration_days" SMALLINT,
  ADD COLUMN "estimate_mode" "TripEstimateMode",
  ADD COLUMN "estimate_amount" BIGINT,
  ADD COLUMN "notes" VARCHAR(1000);

ALTER TABLE "trips" ADD COLUMN "when_sort" INTEGER GENERATED ALWAYS AS ("when_year" * 100 + COALESCE("when_month", 13)) STORED;

ALTER TABLE "trips" DROP CONSTRAINT "trips_dates_check";
ALTER TABLE "trips" ADD CONSTRAINT "trips_dates_check" CHECK (
  ("status" = 'IDEA' AND "start_date" IS NULL AND "end_date" IS NULL)
  OR (
    "status" <> 'IDEA'
    AND "start_date" IS NOT NULL
    AND "end_date" IS NOT NULL
    AND "end_date" >= "start_date"
    AND "end_date" - "start_date" <= 366
  )
);
ALTER TABLE "trips" ADD CONSTRAINT "trips_when_year_check" CHECK ("when_year" IS NULL OR ("when_year" >= 2000 AND "when_year" <= 2100));
ALTER TABLE "trips" ADD CONSTRAINT "trips_when_month_check" CHECK ("when_month" IS NULL OR ("when_month" >= 1 AND "when_month" <= 12));
ALTER TABLE "trips" ADD CONSTRAINT "trips_when_month_year_check" CHECK ("when_month" IS NULL OR "when_year" IS NOT NULL);
ALTER TABLE "trips" ADD CONSTRAINT "trips_duration_days_check" CHECK ("duration_days" IS NULL OR ("duration_days" >= 1 AND "duration_days" <= 366));
ALTER TABLE "trips" ADD CONSTRAINT "trips_estimate_amount_check" CHECK ("estimate_amount" IS NULL OR ("estimate_amount" > 0 AND "estimate_amount" <= 10000000000));
ALTER TABLE "trips" ADD CONSTRAINT "trips_estimate_check" CHECK (("estimate_mode" IS NULL) = ("estimate_amount" IS NULL));

CREATE INDEX "trips_ideas_idx" ON "trips"("owner", "owner_id", "when_sort", "created_at" DESC, "id") WHERE "status" = 'IDEA';
