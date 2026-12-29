-- Spec 176: task weight 1-5 (default 2) and the weight stored on every family mark.
-- Additive only: two columns (one with a default, one nullable) and their CHECKs. Existing rows read 2 / null.
-- Rollback: ALTER TABLE routine_task_marks DROP CONSTRAINT routine_task_marks_weight_chk, DROP COLUMN weight;
-- ALTER TABLE routine_tasks DROP CONSTRAINT routine_tasks_weight_chk, DROP COLUMN weight;

ALTER TABLE "routine_tasks"
  ADD COLUMN "weight" SMALLINT NOT NULL DEFAULT 2,
  ADD CONSTRAINT "routine_tasks_weight_chk" CHECK ("weight" BETWEEN 1 AND 5);

ALTER TABLE "routine_task_marks"
  ADD COLUMN "weight" SMALLINT NULL,
  ADD CONSTRAINT "routine_task_marks_weight_chk" CHECK ("weight" IS NULL OR "weight" BETWEEN 1 AND 5);
