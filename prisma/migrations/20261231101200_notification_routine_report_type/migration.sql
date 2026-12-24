-- Spec 183: notice type of the routine report push (Monday: the week that ended, day 1: the month that ended). Additive, in
-- its own migration (Postgres cannot use a new enum value in the transaction that adds it).
-- Rollback: Postgres cannot drop an enum value; the value stays unused.
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_REPORT';
