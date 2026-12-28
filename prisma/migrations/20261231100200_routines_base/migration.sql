-- Spec 173: routines, their tasks and the task assignees. Additive only (types, tables, indexes).
-- Rollback: DROP TABLE routine_task_assignees, routine_tasks, routines; DROP TYPE the three new enums
-- (the enum values added by 20261231100100_activity_routine_types stay).

CREATE TYPE "RoutineFrequencyKind" AS ENUM ('INTERVAL', 'TIMES_PER_WEEK', 'ONCE');
CREATE TYPE "RoutineTimeKind" AS ENUM ('EXACT', 'PERIOD', 'ANY');
CREATE TYPE "RoutineDayPeriod" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');

CREATE TABLE "routines" (
  "id" TEXT NOT NULL,
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "creator_id" TEXT,
  "name" VARCHAR(60) NOT NULL,
  "description" VARCHAR(500),
  "color" VARCHAR(7) NOT NULL,
  "icon" VARCHAR(64) NOT NULL,
  "archived_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routines_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE TABLE "routine_tasks" (
  "id" TEXT NOT NULL,
  "routine_id" TEXT NOT NULL,
  "creator_id" TEXT,
  "name" VARCHAR(80) NOT NULL,
  "notes" VARCHAR(1000),
  "frequency_kind" "RoutineFrequencyKind" NOT NULL,
  "frequency_unit" "RecurrenceUnit",
  "frequency_interval" INTEGER,
  "weekdays" SMALLINT,
  "times_per_week" SMALLINT,
  "start_date" DATE NOT NULL,
  "end_date" DATE,
  "time_kind" "RoutineTimeKind" NOT NULL,
  "time_of_day" TIME(0),
  "day_period" "RoutineDayPeriod",
  "archived_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_tasks_frequency_check" CHECK (
    ("frequency_kind" = 'INTERVAL'
      AND "frequency_unit" IS NOT NULL
      AND "frequency_interval" IS NOT NULL
      AND "times_per_week" IS NULL)
    OR ("frequency_kind" = 'TIMES_PER_WEEK'
      AND "frequency_unit" IS NULL
      AND "frequency_interval" IS NULL
      AND "times_per_week" BETWEEN 1 AND 6)
    OR ("frequency_kind" = 'ONCE'
      AND "frequency_unit" IS NULL
      AND "frequency_interval" IS NULL
      AND "times_per_week" IS NULL
      AND "end_date" IS NULL)
  ),
  CONSTRAINT "routine_tasks_interval_limits_check" CHECK (
    "frequency_kind" <> 'INTERVAL'
    OR ("frequency_unit" = 'DAY' AND "frequency_interval" BETWEEN 1 AND 365)
    OR ("frequency_unit" = 'WEEK' AND "frequency_interval" BETWEEN 1 AND 52)
    OR ("frequency_unit" = 'MONTH' AND "frequency_interval" BETWEEN 1 AND 24)
    OR ("frequency_unit" = 'YEAR' AND "frequency_interval" BETWEEN 1 AND 10)
  ),
  CONSTRAINT "routine_tasks_weekdays_check" CHECK (
    ("frequency_kind" = 'INTERVAL' AND "frequency_unit" = 'WEEK' AND "weekdays" BETWEEN 1 AND 127)
    OR (("frequency_kind" <> 'INTERVAL' OR "frequency_unit" <> 'WEEK') AND "weekdays" IS NULL)
  ),
  CONSTRAINT "routine_tasks_time_check" CHECK (
    ("time_kind" = 'EXACT' AND "time_of_day" IS NOT NULL AND "day_period" IS NULL)
    OR ("time_kind" = 'PERIOD' AND "time_of_day" IS NULL AND "day_period" IS NOT NULL)
    OR ("time_kind" = 'ANY' AND "time_of_day" IS NULL AND "day_period" IS NULL)
  ),
  CONSTRAINT "routine_tasks_dates_check" CHECK (
    ("end_date" IS NULL OR "end_date" >= "start_date")
    AND "start_date" BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'
  )
);

CREATE TABLE "routine_task_assignees" (
  "task_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "routine_task_assignees_pkey" PRIMARY KEY ("task_id", "user_id")
);

CREATE INDEX "routines_owner_owner_id_archived_at_idx" ON "routines"("owner", "owner_id", "archived_at");
CREATE INDEX "routine_tasks_routine_id_idx" ON "routine_tasks"("routine_id");
CREATE INDEX "routine_task_assignees_user_id_idx" ON "routine_task_assignees"("user_id");

-- Spec 129 function: the same accent- and case-insensitive key the services compare with.
CREATE UNIQUE INDEX "routines_owner_name_active_key"
  ON "routines" ("owner", "owner_id", (lower(immutable_unaccent("name"))))
  WHERE "archived_at" IS NULL;
CREATE UNIQUE INDEX "routine_tasks_routine_name_active_key"
  ON "routine_tasks" ("routine_id", (lower(immutable_unaccent("name"))))
  WHERE "archived_at" IS NULL;

ALTER TABLE "routines" ADD CONSTRAINT "routines_creator_id_fkey"
  FOREIGN KEY ("creator_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_routine_id_fkey"
  FOREIGN KEY ("routine_id") REFERENCES "routines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_creator_id_fkey"
  FOREIGN KEY ("creator_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_task_assignees" ADD CONSTRAINT "routine_task_assignees_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_assignees" ADD CONSTRAINT "routine_task_assignees_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
