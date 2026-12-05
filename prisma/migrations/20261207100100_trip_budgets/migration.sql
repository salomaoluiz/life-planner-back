-- Spec 146: one budget per trip (BRL cents) made of lines, one per finance expense category, plus an optional "Others"
-- amount. Deleting the trip or the category removes the budget or the line.
CREATE TABLE "trip_budgets" (
  "trip_id" TEXT NOT NULL,
  "other_amount" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trip_budgets_pkey" PRIMARY KEY ("trip_id"),
  CONSTRAINT "trip_budgets_other_amount_check" CHECK ("other_amount" IS NULL OR "other_amount" > 0)
);

CREATE TABLE "trip_budget_lines" (
  "id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "category_id" TEXT NOT NULL,
  "amount" BIGINT NOT NULL,
  "position" INTEGER NOT NULL,
  CONSTRAINT "trip_budget_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_budget_lines_amount_check" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "trip_budget_lines_trip_id_category_id_key" ON "trip_budget_lines"("trip_id", "category_id");
CREATE INDEX "trip_budget_lines_category_id_idx" ON "trip_budget_lines"("category_id");

ALTER TABLE "trip_budgets" ADD CONSTRAINT "trip_budgets_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_budget_lines" ADD CONSTRAINT "trip_budget_lines_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip_budgets"("trip_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_budget_lines" ADD CONSTRAINT "trip_budget_lines_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
