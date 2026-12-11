-- Spec 154: the traveler dismissed the trip card of the Home (per user, only the AFTER moment).
ALTER TABLE "trip_travelers" ADD COLUMN "home_dismissed_at" TIMESTAMPTZ(6);
