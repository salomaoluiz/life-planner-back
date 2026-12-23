-- Spec 177: enum values for the swap notices and the history of requests and turn overrides. Additive, in its own
-- migration (Postgres cannot use a new enum value in the transaction that adds it).
-- Rollback: Postgres cannot drop an enum value; the values stay unused.
ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_SWAP';
ALTER TYPE "NotificationModule" ADD VALUE 'ROUTINE';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_SWAP_REQUEST';
ALTER TYPE "ActivityEntityType" ADD VALUE 'ROUTINE_TURN_OVERRIDE';
