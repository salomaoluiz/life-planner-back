-- Spec 184: history entries of routine templates (additive; rollback leaves the enum value, Postgres cannot drop it).
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_TEMPLATE';
