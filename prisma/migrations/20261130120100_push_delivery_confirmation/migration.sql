-- Spec 131: delivery confirmation and resend ladder for Web Push.
ALTER TABLE "notification_deliveries"
  ADD COLUMN "delivered_at" TIMESTAMPTZ(6),
  ADD COLUMN "resend_count" SMALLINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT "notification_deliveries_resend_count_check" CHECK ("resend_count" BETWEEN 0 AND 3);

-- Notices already sent at deploy time are never resent.
UPDATE "notification_deliveries" SET "resend_count" = 3 WHERE "status" = 'SENT';

CREATE INDEX "notification_deliveries_resend_idx" ON "notification_deliveries" ("next_attempt_at")
  WHERE "status" = 'SENT' AND "resend_count" < 3;

CREATE INDEX "notification_deliveries_device_id_delivered_at_idx"
  ON "notification_deliveries" ("device_id", "delivered_at");
