-- Spec 156: packing list of a trip, with packing templates. Additive.
CREATE TYPE "TripPackingQuantityMode" AS ENUM ('NONE', 'FIXED', 'PER_DAY');

CREATE TABLE "trip_packing_items" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "name_key" VARCHAR(120) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "category_key" VARCHAR(40) NOT NULL,
    "notes" VARCHAR(200),
    "quantity_mode" "TripPackingQuantityMode" NOT NULL DEFAULT 'NONE',
    "quantity" SMALLINT,
    "quantity_max" SMALLINT,
    "traveler_id" TEXT,
    "to_buy" BOOLEAN NOT NULL DEFAULT false,
    "packed_at" TIMESTAMPTZ(6),
    "packed_by" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_packing_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_packing_items_quantity_check" CHECK (
      ("quantity_mode" = 'NONE' AND "quantity" IS NULL AND "quantity_max" IS NULL)
      OR ("quantity_mode" = 'FIXED' AND "quantity" BETWEEN 1 AND 999 AND "quantity_max" IS NULL)
      OR ("quantity_mode" = 'PER_DAY' AND "quantity" BETWEEN 1 AND 20 AND ("quantity_max" IS NULL OR "quantity_max" BETWEEN 1 AND 999))
    ),
    CONSTRAINT "trip_packing_items_packed_check" CHECK ("packed_by" IS NULL OR "packed_at" IS NOT NULL)
);

CREATE INDEX "trip_packing_items_trip_id_category_key_idx" ON "trip_packing_items"("trip_id", "category_key");
CREATE INDEX "trip_packing_items_trip_unpacked_idx" ON "trip_packing_items"("trip_id") WHERE "packed_at" IS NULL;

ALTER TABLE "trip_packing_items" ADD CONSTRAINT "trip_packing_items_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_packing_items" ADD CONSTRAINT "trip_packing_items_traveler_id_fkey" FOREIGN KEY ("traveler_id") REFERENCES "trip_travelers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_packing_items" ADD CONSTRAINT "trip_packing_items_packed_by_fkey" FOREIGN KEY ("packed_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_packing_items" ADD CONSTRAINT "trip_packing_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_packing_templates" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "name_key" VARCHAR(60) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_packing_templates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "trip_packing_templates_owner_owner_id_name_key_key" ON "trip_packing_templates"("owner", "owner_id", "name_key");
ALTER TABLE "trip_packing_templates" ADD CONSTRAINT "trip_packing_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_packing_template_items" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "position" SMALLINT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "notes" VARCHAR(200),
    "quantity_mode" "TripPackingQuantityMode" NOT NULL DEFAULT 'NONE',
    "quantity" SMALLINT,
    "quantity_max" SMALLINT,
    "per_traveler" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "trip_packing_template_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_packing_template_items_position_check" CHECK ("position" >= 0 AND "position" <= 199),
    CONSTRAINT "trip_packing_template_items_quantity_check" CHECK (
      ("quantity_mode" = 'NONE' AND "quantity" IS NULL AND "quantity_max" IS NULL)
      OR ("quantity_mode" = 'FIXED' AND "quantity" BETWEEN 1 AND 999 AND "quantity_max" IS NULL)
      OR ("quantity_mode" = 'PER_DAY' AND "quantity" BETWEEN 1 AND 20 AND ("quantity_max" IS NULL OR "quantity_max" BETWEEN 1 AND 999))
    )
);

CREATE UNIQUE INDEX "trip_packing_template_items_template_id_position_key" ON "trip_packing_template_items"("template_id", "position");
ALTER TABLE "trip_packing_template_items" ADD CONSTRAINT "trip_packing_template_items_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "trip_packing_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
