-- Spec 158: weather location of a destination and the global weather cache. Additive; no provider call here.
CREATE TYPE "TripDestinationGeoStatus" AS ENUM ('PENDING', 'RESOLVED', 'AMBIGUOUS', 'NOT_FOUND', 'MANUAL');

ALTER TABLE "trip_destinations"
  ADD COLUMN "geo_status" "TripDestinationGeoStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "geo_source_id" BIGINT,
  ADD COLUMN "geo_label" VARCHAR(200),
  ADD COLUMN "geo_latitude" DECIMAL(8,5),
  ADD COLUMN "geo_longitude" DECIMAL(8,5),
  ADD COLUMN "geo_timezone" TEXT,
  ADD COLUMN "geo_elevation_m" INTEGER,
  ADD COLUMN "geo_resolved_at" TIMESTAMPTZ(6);

ALTER TABLE "trip_destinations" ADD CONSTRAINT "trip_destinations_geo_check" CHECK (
  (geo_status IN ('RESOLVED', 'AMBIGUOUS', 'MANUAL') AND geo_latitude IS NOT NULL AND geo_longitude IS NOT NULL AND geo_timezone IS NOT NULL)
  OR (geo_status IN ('PENDING', 'NOT_FOUND') AND geo_latitude IS NULL AND geo_longitude IS NULL AND geo_timezone IS NULL)
);

CREATE TABLE "weather_geocodes" (
    "query_key" TEXT NOT NULL,
    "results" JSONB NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "weather_geocodes_pkey" PRIMARY KEY ("query_key")
);

CREATE TABLE "weather_forecasts" (
    "location_key" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "daily" JSONB NOT NULL,
    "hourly" JSONB NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "weather_forecasts_pkey" PRIMARY KEY ("location_key")
);
CREATE INDEX "weather_forecasts_fetched_at_idx" ON "weather_forecasts"("fetched_at");

CREATE TABLE "weather_climate_normals" (
    "location_key" TEXT NOT NULL,
    "from_year" SMALLINT NOT NULL,
    "to_year" SMALLINT NOT NULL,
    "days" JSONB NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "weather_climate_normals_pkey" PRIMARY KEY ("location_key", "from_year", "to_year")
);

CREATE TABLE "weather_call_days" (
    "day" DATE NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "weather_call_days_pkey" PRIMARY KEY ("day")
);
