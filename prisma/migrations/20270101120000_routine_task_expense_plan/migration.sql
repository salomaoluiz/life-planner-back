-- Spec 188: additive only (two columns, two indexes, two CHECKs, one FK); no DROP and no data rewrite.
-- A routine task can drive ONE finance recurrence (spec 034 series): `routine_managed` marks it, at most one ACTIVE managed
-- series per task. A DONE mark that made the open occurrence real stores that row in `routine_task_marks.expense_row_id`
-- (undo deletes only that row). Existing series are `routine_managed = false`; nothing changes for them.
-- The 092 owner-version triggers of `financial_recurrences` and `financial_transactions` already fire for these writes and
-- `routine_task_marks` has no finance trigger, so none is added.
-- Rollback: drop the trigger and function, the indexes, the CHECKs, the FK and the three columns (a managed series becomes an ordinary recurrence).
ALTER TABLE "financial_recurrences" ADD COLUMN "routine_managed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "financial_recurrences" ADD COLUMN "routine_ended_reason" VARCHAR(20);
ALTER TABLE "routine_task_marks" ADD COLUMN "expense_row_id" TEXT;

-- A managed series always knows its task (deleting a task releases its series first, so the FK SET NULL never meets this).
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_routine_managed_task_check"
  CHECK ("routine_managed" IS FALSE OR "routine_task_id" IS NOT NULL);
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_routine_ended_reason_check"
  CHECK ("routine_ended_reason" IS NULL OR "routine_ended_reason" IN ('SOURCE_ARCHIVED', 'OWNER_MOVED', 'PLAN_REMOVED', 'TASK_ARCHIVED', 'ROUTINE_ARCHIVED'));

-- One ACTIVE managed series per task (ended ones stay as history: "Set a new plan" creates a new series).
CREATE UNIQUE INDEX "financial_recurrences_managed_task_active_key"
  ON "financial_recurrences"("routine_task_id") WHERE "routine_managed" AND "status" = 'ACTIVE';
-- The batched read of the plans of the tasks on screen (all statuses).
CREATE INDEX "financial_recurrences_managed_task_idx"
  ON "financial_recurrences"("routine_task_id") WHERE "routine_managed";

ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_expense_row_id_fkey"
  FOREIGN KEY ("expense_row_id") REFERENCES "financial_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "routine_task_marks_expense_row_idx" ON "routine_task_marks"("expense_row_id") WHERE "expense_row_id" IS NOT NULL;

-- Belt and braces for every delete path (account or family purge, routine cascade): the FK SET NULL of `routine_task_id`
-- would break the CHECK above, so a task delete first releases its managed series (ended, no longer managed, real rows stay).
CREATE FUNCTION "finance_release_managed_series"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "financial_recurrences"
  SET "routine_managed" = false,
      "status" = 'ENDED',
      "next_occurrence_date" = NULL,
      "routine_ended_reason" = COALESCE("routine_ended_reason", 'PLAN_REMOVED')
  WHERE "routine_task_id" = OLD."id" AND "routine_managed";
  RETURN OLD;
END
$$;
CREATE TRIGGER "routine_tasks_release_managed_series" BEFORE DELETE ON "routine_tasks" FOR EACH ROW EXECUTE FUNCTION "finance_release_managed_series"();
