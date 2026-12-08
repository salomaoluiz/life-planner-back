-- Spec 151: bookings of a trip, the finance link to a booking and the booking items of the itinerary. Additive.
CREATE TYPE "TripBookingKind" AS ENUM ('FLIGHT', 'LODGING', 'CAR_RENTAL', 'TRANSPORT', 'ACTIVITY', 'INSURANCE', 'OTHER');
CREATE TYPE "TripBookingStatus" AS ENUM ('TO_BOOK', 'CONFIRMED', 'CANCELLED');
CREATE TYPE "TripBookingEvent" AS ENUM ('START', 'END');

CREATE TABLE "trip_bookings" (
  "id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "kind" "TripBookingKind" NOT NULL,
  "status" "TripBookingStatus" NOT NULL DEFAULT 'CONFIRMED',
  "title" VARCHAR(80) NOT NULL,
  "supplier" VARCHAR(80),
  "confirmation_code" VARCHAR(40),
  "destination_id" TEXT,
  "start_date" DATE NOT NULL,
  "start_time" TIME(0),
  "end_date" DATE,
  "end_time" TIME(0),
  "from_place" VARCHAR(80),
  "to_place" VARCHAR(80),
  "flight_number" VARCHAR(12),
  "address" VARCHAR(300),
  "url" VARCHAR(2000),
  "phone" VARCHAR(40),
  "notes" VARCHAR(1000),
  "total_amount" BIGINT,
  "currency" VARCHAR(3),
  "pay_at_property" BOOLEAN NOT NULL DEFAULT false,
  "all_travelers" BOOLEAN NOT NULL DEFAULT true,
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_bookings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_bookings_end_time_check" CHECK ("end_time" IS NULL OR "end_date" IS NOT NULL),
  CONSTRAINT "trip_bookings_end_after_start_check" CHECK ("end_date" IS NULL OR "end_date" > "start_date" OR ("end_date" = "start_date" AND ("start_time" IS NULL OR "end_time" IS NULL OR "end_time" > "start_time"))),
  CONSTRAINT "trip_bookings_end_required_check" CHECK ("kind" NOT IN ('LODGING', 'CAR_RENTAL', 'INSURANCE') OR "end_date" IS NOT NULL),
  CONSTRAINT "trip_bookings_flight_number_check" CHECK ("flight_number" IS NULL OR "kind" = 'FLIGHT'),
  CONSTRAINT "trip_bookings_places_check" CHECK (("from_place" IS NULL AND "to_place" IS NULL) OR "kind" IN ('FLIGHT', 'TRANSPORT', 'CAR_RENTAL')),
  CONSTRAINT "trip_bookings_activity_end_check" CHECK ("kind" <> 'ACTIVITY' OR "end_date" IS NULL),
  CONSTRAINT "trip_bookings_insurance_times_check" CHECK ("kind" <> 'INSURANCE' OR ("start_time" IS NULL AND "end_time" IS NULL)),
  CONSTRAINT "trip_bookings_total_check" CHECK ("total_amount" IS NULL OR "total_amount" >= 0),
  CONSTRAINT "trip_bookings_currency_check" CHECK (("total_amount" IS NULL) = ("currency" IS NULL))
);

CREATE INDEX "trip_bookings_trip_id_start_date_start_time_idx" ON "trip_bookings"("trip_id", "start_date", "start_time");

ALTER TABLE "trip_bookings" ADD CONSTRAINT "trip_bookings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_bookings" ADD CONSTRAINT "trip_bookings_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "trip_destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_bookings" ADD CONSTRAINT "trip_bookings_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_booking_travelers" (
  "booking_id" TEXT NOT NULL,
  "traveler_id" TEXT NOT NULL,
  CONSTRAINT "trip_booking_travelers_pkey" PRIMARY KEY ("booking_id", "traveler_id")
);
ALTER TABLE "trip_booking_travelers" ADD CONSTRAINT "trip_booking_travelers_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "trip_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_booking_travelers" ADD CONSTRAINT "trip_booking_travelers_traveler_id_fkey" FOREIGN KEY ("traveler_id") REFERENCES "trip_travelers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A subset that loses its last traveler turns back into "all travelers" (FR 5).
CREATE FUNCTION "trip_booking_travelers_empty_subset"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "trip_bookings" SET "all_travelers" = true
  WHERE "id" = OLD."booking_id" AND "all_travelers" = false
    AND NOT EXISTS (SELECT 1 FROM "trip_booking_travelers" WHERE "booking_id" = OLD."booking_id");
  RETURN NULL;
END
$$;
CREATE TRIGGER "trip_booking_travelers_empty_subset" AFTER DELETE ON "trip_booking_travelers" FOR EACH ROW EXECUTE FUNCTION "trip_booking_travelers_empty_subset"();

-- Finance link: the booking a row (or group) pays. Transfers have none.
ALTER TABLE "financial_transactions" ADD COLUMN "trip_booking_id" TEXT;
ALTER TABLE "financial_installment_plans" ADD COLUMN "trip_booking_id" TEXT;
ALTER TABLE "financial_recurrences" ADD COLUMN "trip_booking_id" TEXT;
ALTER TABLE "financial_splits" ADD COLUMN "trip_booking_id" TEXT;

ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_trip_booking_id_fkey" FOREIGN KEY ("trip_booking_id") REFERENCES "trip_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_installment_plans" ADD CONSTRAINT "financial_installment_plans_trip_booking_id_fkey" FOREIGN KEY ("trip_booking_id") REFERENCES "trip_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_trip_booking_id_fkey" FOREIGN KEY ("trip_booking_id") REFERENCES "trip_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_splits" ADD CONSTRAINT "financial_splits_trip_booking_id_fkey" FOREIGN KEY ("trip_booking_id") REFERENCES "trip_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_booking_trip_check" CHECK ("trip_booking_id" IS NULL OR "trip_id" IS NOT NULL);
ALTER TABLE "financial_installment_plans" ADD CONSTRAINT "financial_installment_plans_booking_trip_check" CHECK ("trip_booking_id" IS NULL OR "trip_id" IS NOT NULL);
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_booking_trip_check" CHECK ("trip_booking_id" IS NULL OR "trip_id" IS NOT NULL);
ALTER TABLE "financial_splits" ADD CONSTRAINT "financial_splits_booking_trip_check" CHECK ("trip_booking_id" IS NULL OR "trip_id" IS NOT NULL);

CREATE INDEX "financial_transactions_trip_booking_idx" ON "financial_transactions"("trip_booking_id") WHERE "trip_booking_id" IS NOT NULL;
CREATE INDEX "financial_installment_plans_trip_booking_idx" ON "financial_installment_plans"("trip_booking_id") WHERE "trip_booking_id" IS NOT NULL;
CREATE INDEX "financial_recurrences_trip_booking_idx" ON "financial_recurrences"("trip_booking_id") WHERE "trip_booking_id" IS NOT NULL;
CREATE INDEX "financial_splits_trip_booking_idx" ON "financial_splits"("trip_booking_id") WHERE "trip_booking_id" IS NOT NULL;

-- The 144 BEFORE INSERT triggers also copy the booking of the group.
CREATE OR REPLACE FUNCTION "finance_inherit_trip_transaction"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."trip_id" IS NULL THEN
    NEW."trip_id" := COALESCE(
      (SELECT "trip_id" FROM "financial_installment_plans" WHERE "id" = NEW."installment_plan_id"),
      (SELECT "trip_id" FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id"),
      (SELECT "trip_id" FROM "financial_splits" WHERE "id" = NEW."split_id"),
      (SELECT "trip_id" FROM "financial_transfers" WHERE "id" = NEW."transfer_id"),
      (SELECT "trip_id" FROM "financial_transactions" WHERE "id" = NEW."refunded_transaction_id"),
      (SELECT "trip_id" FROM "financial_installment_plans" WHERE "id" = NEW."refunded_plan_id")
    );
  END IF;
  IF NEW."trip_booking_id" IS NULL AND NEW."trip_id" IS NOT NULL THEN
    NEW."trip_booking_id" := COALESCE(
      (SELECT "trip_booking_id" FROM "financial_installment_plans" WHERE "id" = NEW."installment_plan_id"),
      (SELECT "trip_booking_id" FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id"),
      (SELECT "trip_booking_id" FROM "financial_splits" WHERE "id" = NEW."split_id"),
      (SELECT "trip_booking_id" FROM "financial_transactions" WHERE "id" = NEW."refunded_transaction_id"),
      (SELECT "trip_booking_id" FROM "financial_installment_plans" WHERE "id" = NEW."refunded_plan_id")
    );
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION "finance_inherit_trip_booking_split"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."trip_booking_id" IS NULL AND NEW."recurrence_id" IS NOT NULL THEN
    NEW."trip_booking_id" := (SELECT "trip_booking_id" FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id");
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "financial_splits_inherit_trip_booking" BEFORE INSERT ON "financial_splits" FOR EACH ROW EXECUTE FUNCTION "finance_inherit_trip_booking_split"();

-- Itinerary: booking items (the booking holds notes and the end time).
ALTER TABLE "trip_itinerary_items" ADD COLUMN "booking_id" TEXT;
ALTER TABLE "trip_itinerary_items" ADD COLUMN "booking_event" "TripBookingEvent";
ALTER TABLE "trip_itinerary_items" ADD CONSTRAINT "trip_itinerary_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "trip_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_itinerary_items" ADD CONSTRAINT "trip_itinerary_items_booking_kind_check" CHECK (("kind" = 'BOOKING') = ("booking_id" IS NOT NULL AND "booking_event" IS NOT NULL AND "place_id" IS NULL AND "title" IS NULL));
CREATE UNIQUE INDEX "trip_itinerary_items_booking_id_booking_event_key" ON "trip_itinerary_items"("booking_id", "booking_event");
