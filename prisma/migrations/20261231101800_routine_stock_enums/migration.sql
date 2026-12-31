-- Spec 186: enum changes for routine stock consumption (additive). Enum additions live in their own migration so the
-- next one can use the new values (spec 127 pattern: a value added in a transaction cannot be used in it).
-- Rollback: Postgres cannot drop an enum value; leave 'ROUTINE' and 'SCHEDULED' in place, DROP TYPE "RoutineStockMode",
-- "StockDemandSource" once nothing uses them.
ALTER TYPE "StockMovementReason" ADD VALUE 'ROUTINE';
ALTER TYPE "StockForecastStatus" ADD VALUE 'SCHEDULED';
CREATE TYPE "RoutineStockMode" AS ENUM ('AUTO', 'ASK');
CREATE TYPE "StockDemandSource" AS ENUM ('ROUTINE_TASK');
