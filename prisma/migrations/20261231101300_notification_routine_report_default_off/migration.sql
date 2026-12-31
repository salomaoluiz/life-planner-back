-- Spec 183: the routine report push is off by default. Preferences store the DISABLED types, so the new type goes into the column
-- default (rows created by `setLastSummaryOn` or a first change) and is appended once to the rows that already exist.
-- Only the `disabled_types` column is touched; the UPDATE is idempotent (rows that already hold the value are skipped).
-- Rollback: ALTER TABLE "notification_preferences" ALTER COLUMN "disabled_types" SET DEFAULT '{}';
--           and remove the value from the arrays with array_remove("disabled_types", 'ROUTINE_REPORT').
ALTER TABLE "notification_preferences" ALTER COLUMN "disabled_types" SET DEFAULT ARRAY['ROUTINE_REPORT']::"NotificationType"[];

UPDATE "notification_preferences"
SET "disabled_types" = array_append("disabled_types", 'ROUTINE_REPORT'::"NotificationType")
WHERE NOT ('ROUTINE_REPORT'::"NotificationType" = ANY("disabled_types"));
