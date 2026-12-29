-- Spec 174: the marks (done or skipped) of routine task occurrences, one row per task and due date. Additive only.
-- Rollback: DROP TABLE routine_task_marks; DROP TYPE "RoutineSkipReason"; DROP TYPE "RoutineMarkStatus"
-- (the enum value added by 20261231100300_activity_routine_mark_type stays).

CREATE TYPE "RoutineMarkStatus" AS ENUM ('DONE', 'SKIPPED');
CREATE TYPE "RoutineSkipReason" AS ENUM ('NO_TIME', 'NOT_NEEDED', 'TRAVELING');

CREATE TABLE "routine_task_marks" (
  "id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "status" "RoutineMarkStatus" NOT NULL,
  "done_by_id" TEXT,
  "marked_by_id" TEXT,
  "marked_at" TIMESTAMPTZ(6) NOT NULL,
  "done_on" DATE NOT NULL,
  "skip_reason_key" "RoutineSkipReason",
  "skip_reason" VARCHAR(200),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_task_marks_pkey" PRIMARY KEY ("id"),
  -- The reason fields only exist on a skipped mark.
  CONSTRAINT "routine_task_marks_skip_fields_chk" CHECK (
    "status" = 'SKIPPED' OR ("skip_reason_key" IS NULL AND "skip_reason" IS NULL)
  ),
  CONSTRAINT "routine_task_marks_skip_reason_len_chk" CHECK (
    "skip_reason" IS NULL OR char_length("skip_reason") BETWEEN 1 AND 200
  ),
  -- A DONE row may lose its user later (SET NULL); a SKIPPED row never has a done-by.
  CONSTRAINT "routine_task_marks_done_by_chk" CHECK ("status" = 'DONE' OR "done_by_id" IS NULL)
);

CREATE UNIQUE INDEX "routine_task_marks_task_id_due_date_key" ON "routine_task_marks"("task_id", "due_date");
CREATE INDEX "routine_task_marks_done_by_id_idx" ON "routine_task_marks"("done_by_id");
CREATE INDEX "routine_task_marks_marked_by_id_idx" ON "routine_task_marks"("marked_by_id");

ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_done_by_id_fkey"
  FOREIGN KEY ("done_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_marked_by_id_fkey"
  FOREIGN KEY ("marked_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
