-- Spec 191: the daily quantity goal of a routine task, its goal days and entries, and the goal of a template task. Additive only
-- (nullable columns and two tables); nothing to backfill, tasks without a goal behave as before.
-- Rollback: DROP TABLE routine_task_goal_entries; DROP TABLE routine_task_goal_days; then for routine_tasks and routine_template_tasks
-- drop the constraint *_goal_check and the four goal_* columns.

ALTER TABLE "routine_tasks"
  ADD COLUMN "goal_amount" DECIMAL(12,2),
  ADD COLUMN "goal_unit" "RoutineGoalUnit",
  ADD COLUMN "goal_unit_label" VARCHAR(20),
  ADD COLUMN "goal_step" DECIMAL(12,2);
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_goal_check" CHECK (
  (
    "goal_amount" IS NULL AND "goal_unit" IS NULL AND "goal_unit_label" IS NULL AND "goal_step" IS NULL
  ) OR (
    "goal_amount" IS NOT NULL AND "goal_unit" IS NOT NULL AND "goal_step" IS NOT NULL
    AND "goal_amount" > 0 AND "goal_step" > 0
    AND (("goal_unit" = 'CUSTOM') = ("goal_unit_label" IS NOT NULL))
  )
);

ALTER TABLE "routine_template_tasks"
  ADD COLUMN "goal_amount" DECIMAL(12,2),
  ADD COLUMN "goal_unit" "RoutineGoalUnit",
  ADD COLUMN "goal_unit_label" VARCHAR(20),
  ADD COLUMN "goal_step" DECIMAL(12,2);
ALTER TABLE "routine_template_tasks" ADD CONSTRAINT "routine_template_tasks_goal_check" CHECK (
  (
    "goal_amount" IS NULL AND "goal_unit" IS NULL AND "goal_unit_label" IS NULL AND "goal_step" IS NULL
  ) OR (
    "goal_amount" IS NOT NULL AND "goal_unit" IS NOT NULL AND "goal_step" IS NOT NULL
    AND "goal_amount" > 0 AND "goal_step" > 0
    AND (("goal_unit" = 'CUSTOM') = ("goal_unit_label" IS NOT NULL))
  )
);

CREATE TABLE "routine_task_goal_days" (
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "goal_amount" DECIMAL(12,2) NOT NULL,
  "goal_unit" "RoutineGoalUnit" NOT NULL,
  "goal_unit_label" VARCHAR(20),
  "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "entry_count" INTEGER NOT NULL DEFAULT 0,
  "last_logged_at" TIMESTAMPTZ(6),

  CONSTRAINT "routine_task_goal_days_pkey" PRIMARY KEY ("task_id", "due_date"),
  CONSTRAINT "routine_task_goal_days_total_check" CHECK ("total" >= 0 AND "entry_count" >= 0),
  CONSTRAINT "routine_task_goal_days_goal_check" CHECK ("goal_amount" > 0)
);

CREATE TABLE "routine_task_goal_entries" (
  "id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "logged_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "logged_by_id" TEXT,
  "client_id" TEXT,

  CONSTRAINT "routine_task_goal_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_task_goal_entries_amount_check" CHECK ("amount" > 0)
);

CREATE INDEX "routine_task_goal_entries_task_id_due_date_logged_at_id_idx"
  ON "routine_task_goal_entries"("task_id", "due_date", "logged_at", "id");
CREATE INDEX "routine_task_goal_entries_logged_by_id_idx" ON "routine_task_goal_entries"("logged_by_id");
CREATE UNIQUE INDEX "routine_task_goal_entries_task_id_client_id_key"
  ON "routine_task_goal_entries"("task_id", "client_id") WHERE "client_id" IS NOT NULL;

ALTER TABLE "routine_task_goal_days" ADD CONSTRAINT "routine_task_goal_days_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_goal_entries" ADD CONSTRAINT "routine_task_goal_entries_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_goal_entries" ADD CONSTRAINT "routine_task_goal_entries_day_fkey"
  FOREIGN KEY ("task_id", "due_date") REFERENCES "routine_task_goal_days"("task_id", "due_date") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_goal_entries" ADD CONSTRAINT "routine_task_goal_entries_logged_by_id_fkey"
  FOREIGN KEY ("logged_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
