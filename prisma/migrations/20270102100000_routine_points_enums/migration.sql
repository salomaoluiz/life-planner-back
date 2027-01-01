-- Spec 189: enum values for the points push and the history of points settings, rewards and redemptions. Additive, in its own
-- migration (Postgres cannot use a new enum value in the transaction that adds it).
-- Rollback: Postgres cannot drop an enum value; the values stay unused.
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_POINTS';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_POINTS_SETTINGS';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_REWARD';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_REWARD_REDEMPTION';
