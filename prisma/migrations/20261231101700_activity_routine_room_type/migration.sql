-- Spec 185: history entries of routine rooms (additive; rollback leaves the enum value, Postgres cannot drop it).
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_ROOM';
