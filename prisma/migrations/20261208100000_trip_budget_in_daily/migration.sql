-- Spec 147: which budget lines feed the daily allowance of the day panel. Existing budgets keep every line in daily.
ALTER TABLE "trip_budgets" ADD COLUMN "other_in_daily" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "trip_budget_lines" ADD COLUMN "in_daily" BOOLEAN NOT NULL DEFAULT true;
