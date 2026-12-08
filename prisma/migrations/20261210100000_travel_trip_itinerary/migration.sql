-- Spec 150: day-by-day itinerary of a trip (settings of a day and its items).
CREATE TYPE "TripItineraryItemKind" AS ENUM ('PLACE', 'NOTE');

CREATE TABLE "trip_itinerary_days" (
  "id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "destination_id" TEXT,
  "title" VARCHAR(60),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_itinerary_days_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "trip_itinerary_days_trip_id_date_key" ON "trip_itinerary_days"("trip_id", "date");

ALTER TABLE "trip_itinerary_days" ADD CONSTRAINT "trip_itinerary_days_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_itinerary_days" ADD CONSTRAINT "trip_itinerary_days_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "trip_destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- A row with neither is deleted by the use case; when the FK nulls the destination of a row without title, the row
-- stays empty and reads ignore it (a destination SET NULL would violate a stricter CHECK, so none is added).

CREATE TABLE "trip_itinerary_items" (
  "id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "day" DATE NOT NULL,
  "position" INTEGER NOT NULL,
  "kind" "TripItineraryItemKind" NOT NULL,
  "place_id" TEXT,
  "title" VARCHAR(80),
  "start_time" TIME(0),
  "end_time" TIME(0),
  "notes" VARCHAR(500),
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_itinerary_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_itinerary_items_position_check" CHECK ("position" >= 0),
  CONSTRAINT "trip_itinerary_items_time_check" CHECK ("end_time" IS NULL OR ("start_time" IS NOT NULL AND "end_time" > "start_time")),
  CONSTRAINT "trip_itinerary_items_place_kind_check" CHECK (("kind" = 'PLACE') = ("place_id" IS NOT NULL AND "title" IS NULL)),
  CONSTRAINT "trip_itinerary_items_note_kind_check" CHECK (("kind" = 'NOTE') = ("title" IS NOT NULL AND "place_id" IS NULL))
);

CREATE INDEX "trip_itinerary_items_trip_id_day_position_idx" ON "trip_itinerary_items"("trip_id", "day", "position");
CREATE INDEX "trip_itinerary_items_place_id_idx" ON "trip_itinerary_items"("place_id");

ALTER TABLE "trip_itinerary_items" ADD CONSTRAINT "trip_itinerary_items_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_itinerary_items" ADD CONSTRAINT "trip_itinerary_items_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "trip_places"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_itinerary_items" ADD CONSTRAINT "trip_itinerary_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
