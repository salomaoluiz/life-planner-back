-- Spec 138: saved closing draft, device of the lock holder and a real FK on the closer (names are read with the
-- purchase). Locks older than 3 minutes are expired by the new rule; orphan closers are cleared before the FK.
ALTER TABLE "stock_purchases"
  ADD COLUMN "closing_device_id" UUID,
  ADD COLUMN "closing_draft" JSONB,
  ADD COLUMN "closing_draft_updated_at" TIMESTAMPTZ(6),
  ADD COLUMN "closing_draft_updated_by" TEXT;

UPDATE "stock_purchases" SET "closing_by" = NULL, "closing_at" = NULL
WHERE "closing_by" IS NOT NULL AND "closing_by" NOT IN (SELECT "id" FROM "User");

ALTER TABLE "stock_purchases"
  ADD CONSTRAINT "stock_purchases_closing_by_fkey" FOREIGN KEY ("closing_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_purchases_closing_draft_updated_by_fkey" FOREIGN KEY ("closing_draft_updated_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
