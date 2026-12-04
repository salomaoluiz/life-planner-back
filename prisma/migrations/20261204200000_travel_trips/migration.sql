-- Spec 143: Travel, trip base. Trips with ordered destinations and travelers (family members or guests).
CREATE TYPE "TripStatus" AS ENUM ('IDEA', 'PLANNING', 'IN_PROGRESS', 'DONE', 'CANCELLED');
CREATE TYPE "TripTravelerKind" AS ENUM ('MEMBER', 'GUEST');

CREATE TABLE "trips" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "creator_id" TEXT,
    "name" VARCHAR(80) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "TripStatus" NOT NULL DEFAULT 'PLANNING',
    "status_changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currency" CHAR(3),
    "color" VARCHAR(7) NOT NULL,
    "icon" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trips_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trips_dates_check" CHECK ("end_date" >= "start_date" AND "end_date" - "start_date" <= 366),
    CONSTRAINT "trips_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$')
);
CREATE INDEX "trips_owner_owner_id_status_start_date_id_idx" ON "trips"("owner", "owner_id", "status", "start_date", "id");
ALTER TABLE "trips" ADD CONSTRAINT "trips_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_destinations" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    CONSTRAINT "trip_destinations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "trip_destinations_trip_id_position_key" ON "trip_destinations"("trip_id", "position");
ALTER TABLE "trip_destinations" ADD CONSTRAINT "trip_destinations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "trip_travelers" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "kind" "TripTravelerKind" NOT NULL,
    "user_id" TEXT,
    "name" VARCHAR(60),
    "former_member" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trip_travelers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_travelers_member_check" CHECK ("kind" <> 'MEMBER' OR ("user_id" IS NOT NULL AND "name" IS NULL)),
    CONSTRAINT "trip_travelers_guest_check" CHECK ("kind" <> 'GUEST' OR "name" IS NOT NULL)
);
CREATE INDEX "trip_travelers_trip_id_position_idx" ON "trip_travelers"("trip_id", "position");
CREATE INDEX "trip_travelers_user_id_idx" ON "trip_travelers"("user_id");
CREATE UNIQUE INDEX "trip_travelers_trip_id_user_id_key" ON "trip_travelers"("trip_id", "user_id") WHERE "user_id" IS NOT NULL;
CREATE UNIQUE INDEX "trip_travelers_trip_id_guest_name_key" ON "trip_travelers"("trip_id", lower(immutable_unaccent("name"))) WHERE "kind" = 'GUEST';
ALTER TABLE "trip_travelers" ADD CONSTRAINT "trip_travelers_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_travelers" ADD CONSTRAINT "trip_travelers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
