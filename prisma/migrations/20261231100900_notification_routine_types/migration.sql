-- Spec 180: notice types of the routine reminders, the daily summary lines and the alerts. Additive, in its own
-- migration (Postgres cannot use a new enum value in the transaction that adds it).
-- Rollback: Postgres cannot drop an enum value; the values stay unused.
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_DAY';
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_ALERT';
