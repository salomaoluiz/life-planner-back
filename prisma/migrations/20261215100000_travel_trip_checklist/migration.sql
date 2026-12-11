-- Spec 155: preparation checklist of a trip, with templates. Additive.
CREATE TYPE "TripChecklistGroup" AS ENUM ('DOCUMENTS', 'HEALTH', 'MONEY', 'CONNECTIVITY', 'TRANSPORT', 'HOME', 'OTHER');

CREATE TABLE "trip_checklist_items" (
    "id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "title_key" VARCHAR(120) NOT NULL,
    "group" "TripChecklistGroup" NOT NULL DEFAULT 'OTHER',
    "notes" VARCHAR(500),
    "days_before" SMALLINT,
    "traveler_id" TEXT,
    "done_at" TIMESTAMPTZ(6),
    "done_by" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_checklist_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_checklist_items_days_before_check" CHECK ("days_before" IS NULL OR ("days_before" >= 0 AND "days_before" <= 365)),
    CONSTRAINT "trip_checklist_items_done_check" CHECK ("done_by" IS NULL OR "done_at" IS NOT NULL)
);

CREATE INDEX "trip_checklist_items_trip_id_idx" ON "trip_checklist_items"("trip_id");
CREATE INDEX "trip_checklist_items_trip_pending_idx" ON "trip_checklist_items"("trip_id") WHERE "done_at" IS NULL;

ALTER TABLE "trip_checklist_items" ADD CONSTRAINT "trip_checklist_items_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_checklist_items" ADD CONSTRAINT "trip_checklist_items_traveler_id_fkey" FOREIGN KEY ("traveler_id") REFERENCES "trip_travelers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_checklist_items" ADD CONSTRAINT "trip_checklist_items_done_by_fkey" FOREIGN KEY ("done_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_checklist_items" ADD CONSTRAINT "trip_checklist_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_checklist_templates" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "name_key" VARCHAR(60) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_checklist_templates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "trip_checklist_templates_owner_owner_id_name_key_key" ON "trip_checklist_templates"("owner", "owner_id", "name_key");
ALTER TABLE "trip_checklist_templates" ADD CONSTRAINT "trip_checklist_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "trip_checklist_template_items" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "position" SMALLINT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "group" "TripChecklistGroup" NOT NULL,
    "notes" VARCHAR(500),
    "days_before" SMALLINT,
    "per_traveler" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "trip_checklist_template_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_checklist_template_items_days_before_check" CHECK ("days_before" IS NULL OR ("days_before" >= 0 AND "days_before" <= 365)),
    CONSTRAINT "trip_checklist_template_items_position_check" CHECK ("position" >= 0 AND "position" <= 99)
);

CREATE UNIQUE INDEX "trip_checklist_template_items_template_id_position_key" ON "trip_checklist_template_items"("template_id", "position");
ALTER TABLE "trip_checklist_template_items" ADD CONSTRAINT "trip_checklist_template_items_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "trip_checklist_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
