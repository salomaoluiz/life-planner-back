-- Spec 185: routine rooms, schedule mode "from the last time done", maintenance flag and mark note.
-- Additive: two tables, new columns with defaults or null, new constraints. The only constraint change is the weekdays
-- CHECK swap (DROP + ADD of a constraint, no data touched); the new CHECK accepts every row the old one accepted.
-- Existing monthly/yearly tasks become automatic maintenance after this migration (computed on read, no data change).
-- Rollback: ALTER TABLE ... DROP the new columns/constraints, restore the old weekdays CHECK, DROP TABLE routine_room_lists, routine_rooms;
-- DROP TYPE "RoutineScheduleMode".

CREATE TYPE "RoutineScheduleMode" AS ENUM ('CALENDAR', 'FROM_LAST_DONE');

CREATE TABLE "routine_rooms" (
  "id" TEXT NOT NULL,
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "color" VARCHAR(7) NOT NULL,
  "icon" VARCHAR(64) NOT NULL,
  "position" SMALLINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_rooms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_rooms_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT "routine_rooms_position_check" CHECK ("position" BETWEEN 0 AND 49)
);

CREATE INDEX "routine_rooms_owner_owner_id_position_idx" ON "routine_rooms"("owner", "owner_id", "position");

-- Spec 129 function: the same accent- and case-insensitive key the services compare with.
CREATE UNIQUE INDEX "routine_rooms_owner_name_key"
  ON "routine_rooms" ("owner", "owner_id", (lower(immutable_unaccent("name"))));

CREATE TABLE "routine_room_lists" (
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "seeded_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_room_lists_pkey" PRIMARY KEY ("owner", "owner_id")
);

-- Tasks.
ALTER TABLE "routine_tasks"
  ADD COLUMN "room_id" TEXT,
  ADD COLUMN "schedule_mode" "RoutineScheduleMode" NOT NULL DEFAULT 'CALENDAR',
  ADD COLUMN "last_done_before" DATE,
  ADD COLUMN "maintenance" BOOLEAN;

ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_room_id_fkey"
  FOREIGN KEY ("room_id") REFERENCES "routine_rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "routine_tasks_room_id_idx" ON "routine_tasks"("room_id");

ALTER TABLE "routine_tasks"
  ADD CONSTRAINT "routine_tasks_schedule_mode_check"
    CHECK ("schedule_mode" = 'CALENDAR' OR "frequency_kind" = 'INTERVAL'),
  ADD CONSTRAINT "routine_tasks_last_done_before_check"
    CHECK ("last_done_before" IS NULL OR "schedule_mode" = 'FROM_LAST_DONE');

-- A FROM_LAST_DONE WEEK interval has no fixed weekdays; every other combination is unchanged.
ALTER TABLE "routine_tasks" DROP CONSTRAINT "routine_tasks_weekdays_check";
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_weekdays_check" CHECK (
  ("frequency_kind" = 'INTERVAL' AND "frequency_unit" = 'WEEK' AND "schedule_mode" = 'CALENDAR'
    AND "weekdays" BETWEEN 1 AND 127)
  OR ("frequency_kind" = 'INTERVAL' AND "frequency_unit" = 'WEEK' AND "schedule_mode" = 'FROM_LAST_DONE'
    AND "weekdays" IS NULL)
  OR (("frequency_kind" <> 'INTERVAL' OR "frequency_unit" <> 'WEEK') AND "weekdays" IS NULL)
);

-- Marks: an optional note, only on a DONE mark.
ALTER TABLE "routine_task_marks" ADD COLUMN "note" VARCHAR(200);
ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_note_check"
  CHECK ("note" IS NULL OR "status" = 'DONE');

-- Template tasks.
ALTER TABLE "routine_template_tasks"
  ADD COLUMN "room_name" VARCHAR(40),
  ADD COLUMN "schedule_mode" "RoutineScheduleMode" NOT NULL DEFAULT 'CALENDAR',
  ADD COLUMN "maintenance" BOOLEAN;

ALTER TABLE "routine_template_tasks" ADD CONSTRAINT "routine_template_tasks_schedule_mode_check"
  CHECK ("schedule_mode" = 'CALENDAR' OR "frequency_kind" = 'INTERVAL');

ALTER TABLE "routine_template_tasks" DROP CONSTRAINT "routine_template_tasks_weekdays_check";
ALTER TABLE "routine_template_tasks" ADD CONSTRAINT "routine_template_tasks_weekdays_check" CHECK (
  ("frequency_kind" = 'INTERVAL' AND "frequency_unit" = 'WEEK' AND "schedule_mode" = 'CALENDAR'
    AND "weekdays" BETWEEN 1 AND 127)
  OR ("frequency_kind" = 'INTERVAL' AND "frequency_unit" = 'WEEK' AND "schedule_mode" = 'FROM_LAST_DONE'
    AND "weekdays" IS NULL)
  OR (("frequency_kind" <> 'INTERVAL' OR "frequency_unit" <> 'WEEK') AND "weekdays" IS NULL)
);
