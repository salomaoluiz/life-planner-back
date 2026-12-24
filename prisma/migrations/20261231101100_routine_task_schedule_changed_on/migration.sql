-- Spec 182: the day the due dates of a task last changed (frequency or start date edit).
-- Additive and nullable, no backfill (null = the schedule never changed).
-- Rollback: ALTER TABLE "routine_tasks" DROP COLUMN "schedule_changed_on";
ALTER TABLE "routine_tasks" ADD COLUMN "schedule_changed_on" DATE;
