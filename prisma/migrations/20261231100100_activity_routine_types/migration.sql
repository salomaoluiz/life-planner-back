-- Spec 173: history of the routines module (additive; rollback leaves the enum values, Postgres cannot drop them).
ALTER TYPE "ActivityModule" ADD VALUE 'ROUTINE';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_TASK';
