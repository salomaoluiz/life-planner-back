-- Spec 149: places of a trip and the place categories of a user or a family.
CREATE TYPE "TripPlacePriority" AS ENUM ('MUST', 'WANT', 'MAYBE');

CREATE TABLE "trip_place_categories" (
  "id" TEXT NOT NULL,
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "name_key" VARCHAR(40) NOT NULL,
  "color" CHAR(7) NOT NULL,
  "icon" VARCHAR(64) NOT NULL,
  "suggestion_key" VARCHAR(20),
  "archived_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_place_categories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "trip_place_categories_owner_owner_id_idx" ON "trip_place_categories"("owner", "owner_id");
CREATE UNIQUE INDEX "trip_place_categories_name_key_uq" ON "trip_place_categories"("owner", "owner_id", "name_key") WHERE "archived_at" IS NULL;
CREATE UNIQUE INDEX "trip_place_categories_suggestion_key_uq" ON "trip_place_categories"("owner", "owner_id", "suggestion_key") WHERE "suggestion_key" IS NOT NULL;

CREATE TABLE "trip_places" (
  "id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "category_id" TEXT,
  "destination_id" TEXT,
  "maps_url" VARCHAR(2048),
  "address" VARCHAR(200),
  "priority" "TripPlacePriority" NOT NULL DEFAULT 'WANT',
  "cost_amount" BIGINT,
  "cost_currency" CHAR(3),
  "opening_hours" VARCHAR(120),
  "notes" TEXT,
  "visited_on" DATE,
  "rating" SMALLINT,
  "recommend" BOOLEAN,
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_places_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_places_cost_amount_check" CHECK ("cost_amount" IS NULL OR "cost_amount" >= 0),
  CONSTRAINT "trip_places_cost_pair_check" CHECK (("cost_amount" IS NULL) = ("cost_currency" IS NULL)),
  CONSTRAINT "trip_places_notes_check" CHECK ("notes" IS NULL OR char_length("notes") <= 1000),
  CONSTRAINT "trip_places_rating_check" CHECK ("rating" IS NULL OR ("rating" BETWEEN 1 AND 5)),
  CONSTRAINT "trip_places_visit_check" CHECK ("visited_on" IS NOT NULL OR ("rating" IS NULL AND "recommend" IS NULL))
);

CREATE INDEX "trip_places_trip_id_idx" ON "trip_places"("trip_id");
CREATE INDEX "trip_places_visited_idx" ON "trip_places"("trip_id") WHERE "visited_on" IS NOT NULL;
CREATE INDEX "trip_places_category_id_idx" ON "trip_places"("category_id");

ALTER TABLE "trip_places" ADD CONSTRAINT "trip_places_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_places" ADD CONSTRAINT "trip_places_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "trip_place_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trip_places" ADD CONSTRAINT "trip_places_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "trip_destinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_places" ADD CONSTRAINT "trip_places_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
