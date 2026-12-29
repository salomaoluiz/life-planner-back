-- Spec 174: history of the routine marks (additive; rollback leaves the enum value, Postgres cannot drop it).
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_TASK_MARK';
