-- Spec 137 FR 15: the price history keeps the unit it was paid in, so a price per unit is never compared with a
-- price per kg.
ALTER TABLE "stock_price_history" ADD COLUMN "unit" "StockUnit";

UPDATE "stock_price_history" h
SET "unit" = i."unit"
FROM "stock_items" i
WHERE h."item_id" = i."id";

ALTER TABLE "stock_price_history" ALTER COLUMN "unit" SET NOT NULL;
