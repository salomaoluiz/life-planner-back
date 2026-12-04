-- Spec 144: finance rows and their groups can belong to one trip. The link is a nullable column (no join table);
-- deleting a trip only clears it.
ALTER TABLE "financial_transactions" ADD COLUMN "trip_id" TEXT;
ALTER TABLE "financial_installment_plans" ADD COLUMN "trip_id" TEXT;
ALTER TABLE "financial_recurrences" ADD COLUMN "trip_id" TEXT;
ALTER TABLE "financial_splits" ADD COLUMN "trip_id" TEXT;
ALTER TABLE "financial_transfers" ADD COLUMN "trip_id" TEXT;

ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_installment_plans" ADD CONSTRAINT "financial_installment_plans_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_splits" ADD CONSTRAINT "financial_splits_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_transfers" ADD CONSTRAINT "financial_transfers_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "financial_transactions_trip_idx" ON "financial_transactions"("trip_id", "date" DESC, "id") WHERE "trip_id" IS NOT NULL;
CREATE INDEX "financial_installment_plans_trip_idx" ON "financial_installment_plans"("trip_id") WHERE "trip_id" IS NOT NULL;
CREATE INDEX "financial_recurrences_trip_idx" ON "financial_recurrences"("trip_id") WHERE "trip_id" IS NOT NULL;
CREATE INDEX "financial_splits_trip_idx" ON "financial_splits"("trip_id") WHERE "trip_id" IS NOT NULL;
CREATE INDEX "financial_transfers_trip_idx" ON "financial_transfers"("trip_id") WHERE "trip_id" IS NOT NULL;

ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_trip_stock_check" CHECK ("trip_id" IS NULL OR "stock_purchase_id" IS NULL);

-- Rule 3: a row created by a linked group (installment regeneration, materialized occurrence, split part, transfer
-- sides, refund of a linked purchase or plan) copies the trip of its group, so every row-writing path inherits it.
CREATE FUNCTION "finance_inherit_trip_transaction"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."trip_id" IS NULL THEN
    NEW."trip_id" := COALESCE(
      (SELECT "trip_id" FROM "financial_installment_plans" WHERE "id" = NEW."installment_plan_id"),
      (SELECT "trip_id" FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id"),
      (SELECT "trip_id" FROM "financial_splits" WHERE "id" = NEW."split_id"),
      (SELECT "trip_id" FROM "financial_transfers" WHERE "id" = NEW."transfer_id"),
      (SELECT "trip_id" FROM "financial_transactions" WHERE "id" = NEW."refunded_transaction_id"),
      (SELECT "trip_id" FROM "financial_installment_plans" WHERE "id" = NEW."refunded_plan_id")
    );
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "financial_transactions_inherit_trip" BEFORE INSERT ON "financial_transactions" FOR EACH ROW EXECUTE FUNCTION "finance_inherit_trip_transaction"();

CREATE FUNCTION "finance_inherit_trip_occurrence"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."trip_id" IS NULL AND NEW."recurrence_id" IS NOT NULL THEN
    NEW."trip_id" := (SELECT "trip_id" FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id");
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "financial_transfers_inherit_trip" BEFORE INSERT ON "financial_transfers" FOR EACH ROW EXECUTE FUNCTION "finance_inherit_trip_occurrence"();
CREATE TRIGGER "financial_splits_inherit_trip" BEFORE INSERT ON "financial_splits" FOR EACH ROW EXECUTE FUNCTION "finance_inherit_trip_occurrence"();

-- Rule 24: a trip rename or delete changes what cached finance lists show (the chip), so the trip owner and every
-- owner of a linked row get a new version. Deferred, like the 092 triggers.
CREATE FUNCTION "finance_bump_trip"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r RECORD;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."name" = NEW."name" AND OLD."color" = NEW."color" AND OLD."icon" = NEW."icon" THEN
    RETURN NULL;
  END IF;
  PERFORM "finance_bump_owner"(OLD."owner", OLD."owner_id");
  FOR r IN SELECT DISTINCT "owner", "owner_id" FROM "financial_transactions" WHERE "trip_id" = OLD."id" LOOP
    PERFORM "finance_bump_owner"(r."owner", r."owner_id");
  END LOOP;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER "trips_bump_finance_versions" AFTER UPDATE OR DELETE ON "trips" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_trip"();
