-- Spec 152: metadata of the files attached to a booking (the bytes live in the file storage). Additive.
CREATE TABLE "trip_booking_attachments" (
  "id" TEXT NOT NULL,
  "booking_id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "extension" VARCHAR(5) NOT NULL,
  "content_type" VARCHAR(40) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "thumb_size_bytes" INTEGER NOT NULL DEFAULT 0,
  "width" INTEGER,
  "height" INTEGER,
  "sha256" CHAR(64) NOT NULL,
  "storage_key" VARCHAR(200) NOT NULL,
  "thumb_key" VARCHAR(200),
  "position" INTEGER NOT NULL,
  "uploaded_by" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_booking_attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_booking_attachments_extension_check" CHECK ("extension" IN ('pdf', 'jpg', 'png', 'webp')),
  CONSTRAINT "trip_booking_attachments_content_type_check" CHECK ("content_type" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT "trip_booking_attachments_size_check" CHECK ("size_bytes" > 0 AND "thumb_size_bytes" >= 0),
  CONSTRAINT "trip_booking_attachments_dimensions_check" CHECK (("width" IS NULL AND "height" IS NULL) OR ("width" > 0 AND "height" > 0)),
  CONSTRAINT "trip_booking_attachments_position_check" CHECK ("position" >= 0)
);

CREATE UNIQUE INDEX "trip_booking_attachments_storage_key_key" ON "trip_booking_attachments"("storage_key");
CREATE UNIQUE INDEX "trip_booking_attachments_thumb_key_key" ON "trip_booking_attachments"("thumb_key");
CREATE INDEX "trip_booking_attachments_trip_id_idx" ON "trip_booking_attachments"("trip_id");
ALTER TABLE "trip_booking_attachments" ADD CONSTRAINT "trip_booking_attachments_booking_position_key" UNIQUE ("booking_id", "position") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE "trip_booking_attachments" ADD CONSTRAINT "trip_booking_attachments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "trip_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_booking_attachments" ADD CONSTRAINT "trip_booking_attachments_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_booking_attachments" ADD CONSTRAINT "trip_booking_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
