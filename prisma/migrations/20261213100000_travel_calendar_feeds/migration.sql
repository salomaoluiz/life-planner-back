-- Spec 153: one private calendar link per (trip, user). The token is an HMAC of the id and the version. Additive.
CREATE TABLE "trip_calendar_feeds" (
  "id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "include_itinerary" BOOLEAN NOT NULL DEFAULT true,
  "include_trip" BOOLEAN NOT NULL DEFAULT true,
  "locale" VARCHAR(5) NOT NULL DEFAULT 'pt-BR',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rotated_at" TIMESTAMPTZ(6),
  "last_fetched_at" TIMESTAMPTZ(6),
  CONSTRAINT "trip_calendar_feeds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_calendar_feeds_version_check" CHECK ("version" >= 1),
  CONSTRAINT "trip_calendar_feeds_locale_check" CHECK ("locale" IN ('pt-BR', 'en-US'))
);

CREATE UNIQUE INDEX "trip_calendar_feeds_trip_id_user_id_key" ON "trip_calendar_feeds"("trip_id", "user_id");
CREATE INDEX "trip_calendar_feeds_user_id_idx" ON "trip_calendar_feeds"("user_id");

ALTER TABLE "trip_calendar_feeds" ADD CONSTRAINT "trip_calendar_feeds_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_calendar_feeds" ADD CONSTRAINT "trip_calendar_feeds_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
