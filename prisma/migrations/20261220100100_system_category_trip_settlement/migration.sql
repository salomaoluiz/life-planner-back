-- Spec 160: system categories of the trip settlement rows (own migration: a new enum value can't be used in the same transaction).
ALTER TYPE "SystemCategoryKey" ADD VALUE 'TRIP_SETTLEMENT_IN';
ALTER TYPE "SystemCategoryKey" ADD VALUE 'TRIP_SETTLEMENT_OUT';
