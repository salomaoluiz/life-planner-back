-- Spec 187: additive; the only DROP is the widened CHECK of stock_movements (a constraint swap, no data touched).
-- Finance rows and their groups can be linked to one routine and, optionally, to one task of it. The link is a pair of
-- nullable TEXT columns (no join table); deleting a routine or a task only clears the link (ON DELETE SET NULL).
-- Rollback: drop the triggers, functions, indexes, CHECKs and the eight columns; restore the previous discard CHECK.
ALTER TABLE "financial_transactions" ADD COLUMN "routine_id" TEXT, ADD COLUMN "routine_task_id" TEXT;
ALTER TABLE "financial_installment_plans" ADD COLUMN "routine_id" TEXT, ADD COLUMN "routine_task_id" TEXT;
ALTER TABLE "financial_recurrences" ADD COLUMN "routine_id" TEXT, ADD COLUMN "routine_task_id" TEXT;
ALTER TABLE "financial_splits" ADD COLUMN "routine_id" TEXT, ADD COLUMN "routine_task_id" TEXT;

ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_routine_id_fkey" FOREIGN KEY ("routine_id") REFERENCES "routines"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_routine_task_id_fkey" FOREIGN KEY ("routine_task_id") REFERENCES "routine_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_installment_plans" ADD CONSTRAINT "financial_installment_plans_routine_id_fkey" FOREIGN KEY ("routine_id") REFERENCES "routines"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_installment_plans" ADD CONSTRAINT "financial_installment_plans_routine_task_id_fkey" FOREIGN KEY ("routine_task_id") REFERENCES "routine_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_routine_id_fkey" FOREIGN KEY ("routine_id") REFERENCES "routines"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_routine_task_id_fkey" FOREIGN KEY ("routine_task_id") REFERENCES "routine_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_splits" ADD CONSTRAINT "financial_splits_routine_id_fkey" FOREIGN KEY ("routine_id") REFERENCES "routines"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "financial_splits" ADD CONSTRAINT "financial_splits_routine_task_id_fkey" FOREIGN KEY ("routine_task_id") REFERENCES "routine_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A task is only linked together with its routine.
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_routine_task_check" CHECK ("routine_task_id" IS NULL OR "routine_id" IS NOT NULL);
ALTER TABLE "financial_installment_plans" ADD CONSTRAINT "financial_installment_plans_routine_task_check" CHECK ("routine_task_id" IS NULL OR "routine_id" IS NOT NULL);
ALTER TABLE "financial_recurrences" ADD CONSTRAINT "financial_recurrences_routine_task_check" CHECK ("routine_task_id" IS NULL OR "routine_id" IS NOT NULL);
ALTER TABLE "financial_splits" ADD CONSTRAINT "financial_splits_routine_task_check" CHECK ("routine_task_id" IS NULL OR "routine_id" IS NOT NULL);

CREATE INDEX "financial_transactions_routine_idx" ON "financial_transactions"("routine_id", "date" DESC, "id") WHERE "routine_id" IS NOT NULL;
CREATE INDEX "financial_installment_plans_routine_idx" ON "financial_installment_plans"("routine_id") WHERE "routine_id" IS NOT NULL;
CREATE INDEX "financial_recurrences_routine_idx" ON "financial_recurrences"("routine_id") WHERE "routine_id" IS NOT NULL;
CREATE INDEX "financial_splits_routine_idx" ON "financial_splits"("routine_id") WHERE "routine_id" IS NOT NULL;
CREATE INDEX "financial_transactions_routine_task_idx" ON "financial_transactions"("routine_task_id") WHERE "routine_task_id" IS NOT NULL;

-- A row created by a linked group (installment regeneration, materialized occurrence, split part, refund of a linked
-- purchase or plan) copies the routine AND the task of ONE source, so the pair never mixes sources. Transfers get nothing.
-- Twins of the 144 trip triggers, which are not modified.
CREATE FUNCTION "finance_inherit_routine_transaction"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  src RECORD;
BEGIN
  IF NEW."routine_id" IS NULL THEN
    SELECT s."routine_id", s."routine_task_id" INTO src FROM (
      SELECT 1 AS pri, "routine_id", "routine_task_id" FROM "financial_installment_plans" WHERE "id" = NEW."installment_plan_id"
      UNION ALL
      SELECT 2, "routine_id", "routine_task_id" FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id"
      UNION ALL
      SELECT 3, "routine_id", "routine_task_id" FROM "financial_splits" WHERE "id" = NEW."split_id"
      UNION ALL
      SELECT 4, "routine_id", "routine_task_id" FROM "financial_transactions" WHERE "id" = NEW."refunded_transaction_id"
      UNION ALL
      SELECT 5, "routine_id", "routine_task_id" FROM "financial_installment_plans" WHERE "id" = NEW."refunded_plan_id"
    ) s WHERE s."routine_id" IS NOT NULL ORDER BY s.pri LIMIT 1;
    IF FOUND THEN
      NEW."routine_id" := src."routine_id";
      NEW."routine_task_id" := src."routine_task_id";
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "financial_transactions_inherit_routine" BEFORE INSERT ON "financial_transactions" FOR EACH ROW EXECUTE FUNCTION "finance_inherit_routine_transaction"();

CREATE FUNCTION "finance_inherit_routine_occurrence"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  src RECORD;
BEGIN
  IF NEW."routine_id" IS NULL AND NEW."recurrence_id" IS NOT NULL THEN
    SELECT "routine_id", "routine_task_id" INTO src FROM "financial_recurrences" WHERE "id" = NEW."recurrence_id";
    IF FOUND THEN
      NEW."routine_id" := src."routine_id";
      NEW."routine_task_id" := src."routine_task_id";
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "financial_splits_inherit_routine" BEFORE INSERT ON "financial_splits" FOR EACH ROW EXECUTE FUNCTION "finance_inherit_routine_occurrence"();

-- A routine rename/recolor/delete and a task rename/delete change what cached finance lists show (the chip), so the
-- routine owner and every owner of a linked row get a new version. Deferred, like the 092 and 144 triggers.
-- On DELETE the FK SET NULL has already updated the linked rows by commit time (the 092 row triggers bump their
-- owners then), so the delete branch only bumps the routine owner.
CREATE FUNCTION "finance_bump_routine"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r RECORD;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."name" = NEW."name" AND OLD."color" = NEW."color" AND OLD."icon" = NEW."icon" THEN
    RETURN NULL;
  END IF;
  PERFORM "finance_bump_owner"(OLD."owner", OLD."owner_id");
  IF TG_OP = 'UPDATE' THEN
    FOR r IN SELECT DISTINCT "owner", "owner_id" FROM "financial_transactions" WHERE "routine_id" = OLD."id" LOOP
      PERFORM "finance_bump_owner"(r."owner", r."owner_id");
    END LOOP;
  END IF;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER "routines_bump_finance_versions" AFTER UPDATE OR DELETE ON "routines" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_routine"();

CREATE FUNCTION "finance_bump_routine_task"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r RECORD;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."name" = NEW."name" THEN
    RETURN NULL;
  END IF;
  FOR r IN SELECT "owner", "owner_id" FROM "routines" WHERE "id" = OLD."routine_id" LOOP
    PERFORM "finance_bump_owner"(r."owner", r."owner_id");
  END LOOP;
  IF TG_OP = 'UPDATE' THEN
    FOR r IN SELECT DISTINCT "owner", "owner_id" FROM "financial_transactions" WHERE "routine_task_id" = OLD."id" LOOP
      PERFORM "finance_bump_owner"(r."owner", r."owner_id");
    END LOOP;
  END IF;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER "routine_tasks_bump_finance_versions" AFTER UPDATE OR DELETE ON "routine_tasks" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "finance_bump_routine_task"();

-- Routine CONSUME movements carry the value of what was taken out (lot price, else last price, else NONE), shown apart
-- from the finance total. Only the allowed set widens: every existing row stays valid (DISCARD rows have a source,
-- spec 186 routine rows have none).
ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_discard_value_check";
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_discard_value_check"
  CHECK (
    (
      (("type" = 'DISCARD') AND "value_source" IS NOT NULL)
      OR (("type" <> 'DISCARD') AND ("value_source" IS NULL OR ("type" = 'CONSUME' AND "reason" = 'ROUTINE')))
    )
    AND ("value_cents" IS NULL OR ("value_cents" >= 0 AND "currency" IS NOT NULL AND ("type" = 'DISCARD' OR ("type" = 'CONSUME' AND "reason" = 'ROUTINE'))))
  );
