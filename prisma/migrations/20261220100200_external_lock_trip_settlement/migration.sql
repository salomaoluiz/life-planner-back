-- Spec 160: the module that manages a settlement row (edit and delete go through the trip).
ALTER TYPE "TransactionExternalLock" ADD VALUE 'TRIP_SETTLEMENT';
