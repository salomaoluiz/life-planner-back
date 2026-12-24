-- Spec 180: per-user per-routine mute of the routine notices and the partial index the reminder tick reads. Additive only.
-- Rollback: DROP TABLE routine_notice_mutes; DROP INDEX routine_tasks_exact_time_idx (the enum values added by
-- 20261231100900_notification_routine_types stay).

CREATE TABLE "routine_notice_mutes" (
  "routine_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "routine_notice_mutes_pkey" PRIMARY KEY ("routine_id", "user_id")
);

CREATE INDEX "routine_notice_mutes_user_id_idx" ON "routine_notice_mutes"("user_id");

ALTER TABLE "routine_notice_mutes" ADD CONSTRAINT "routine_notice_mutes_routine_id_fkey"
  FOREIGN KEY ("routine_id") REFERENCES "routines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_notice_mutes" ADD CONSTRAINT "routine_notice_mutes_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The reminder tick reads only the exact-time tasks that are not archived.
CREATE INDEX "routine_tasks_exact_time_idx" ON "routine_tasks"("time_kind", "time_of_day")
  WHERE "archived_at" IS NULL AND "time_kind" = 'EXACT';
