-- Spec 184: routine templates (personal or family) and their ordered tasks. Additive only (two tables, indexes, constraints).
-- Rollback: DROP TABLE routine_template_tasks; DROP TABLE routine_templates;

CREATE TABLE "routine_templates" (
  "id" TEXT NOT NULL,
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "creator_id" TEXT,
  "name" VARCHAR(60) NOT NULL,
  "description" VARCHAR(500),
  "color" VARCHAR(7) NOT NULL,
  "icon" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_templates_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE TABLE "routine_template_tasks" (
  "id" TEXT NOT NULL,
  "template_id" TEXT NOT NULL,
  "position" SMALLINT NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "notes" VARCHAR(1000),
  "frequency_kind" "RoutineFrequencyKind" NOT NULL,
  "frequency_unit" "RecurrenceUnit",
  "frequency_interval" INTEGER,
  "weekdays" SMALLINT,
  "times_per_week" SMALLINT,
  "time_kind" "RoutineTimeKind" NOT NULL,
  "time_of_day" TIME(0),
  "day_period" "RoutineDayPeriod",
  "weight" SMALLINT NOT NULL DEFAULT 2,

  CONSTRAINT "routine_template_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_template_tasks_position_check" CHECK ("position" BETWEEN 0 AND 99),
  CONSTRAINT "routine_template_tasks_weight_chk" CHECK ("weight" BETWEEN 1 AND 5),
  CONSTRAINT "routine_template_tasks_frequency_check" CHECK (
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
      AND "times_per_week" IS NULL)
  ),
  CONSTRAINT "routine_template_tasks_interval_limits_check" CHECK (
    "frequency_kind" <> 'INTERVAL'
    OR ("frequency_unit" = 'DAY' AND "frequency_interval" BETWEEN 1 AND 365)
    OR ("frequency_unit" = 'WEEK' AND "frequency_interval" BETWEEN 1 AND 52)
    OR ("frequency_unit" = 'MONTH' AND "frequency_interval" BETWEEN 1 AND 24)
    OR ("frequency_unit" = 'YEAR' AND "frequency_interval" BETWEEN 1 AND 10)
  ),
  CONSTRAINT "routine_template_tasks_weekdays_check" CHECK (
    ("frequency_kind" = 'INTERVAL' AND "frequency_unit" = 'WEEK' AND "weekdays" BETWEEN 1 AND 127)
    OR (("frequency_kind" <> 'INTERVAL' OR "frequency_unit" <> 'WEEK') AND "weekdays" IS NULL)
  ),
  CONSTRAINT "routine_template_tasks_time_check" CHECK (
    ("time_kind" = 'EXACT' AND "time_of_day" IS NOT NULL AND "day_period" IS NULL)
    OR ("time_kind" = 'PERIOD' AND "time_of_day" IS NULL AND "day_period" IS NOT NULL)
    OR ("time_kind" = 'ANY' AND "time_of_day" IS NULL AND "day_period" IS NULL)
  )
);

CREATE INDEX "routine_templates_owner_owner_id_idx" ON "routine_templates"("owner", "owner_id");
CREATE UNIQUE INDEX "routine_template_tasks_template_id_position_key"
  ON "routine_template_tasks"("template_id", "position");

-- Spec 129 function: the same accent- and case-insensitive key the services compare with.
CREATE UNIQUE INDEX "routine_templates_owner_name_key"
  ON "routine_templates" ("owner", "owner_id", (lower(immutable_unaccent("name"))));
CREATE UNIQUE INDEX "routine_template_tasks_template_name_key"
  ON "routine_template_tasks" ("template_id", (lower(immutable_unaccent("name"))));

ALTER TABLE "routine_templates" ADD CONSTRAINT "routine_templates_creator_id_fkey"
  FOREIGN KEY ("creator_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_template_tasks" ADD CONSTRAINT "routine_template_tasks_template_id_fkey"
  FOREIGN KEY ("template_id") REFERENCES "routine_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
