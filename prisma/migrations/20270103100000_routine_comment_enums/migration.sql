-- Spec 190: enum values for the comment push and the history of occurrence comments. Additive, in its own migration (Postgres
-- cannot use a new enum value in the transaction that adds it).
-- Rollback: Postgres cannot drop an enum value; the values stay unused.
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_COMMENT';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_OCCURRENCE_COMMENT';
