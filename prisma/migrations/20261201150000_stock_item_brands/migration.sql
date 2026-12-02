-- Spec 133: brands under the stock item. Breaking: stock_items loses brand, barcode and estimated_unit_price_cents.
-- Rollback note: a down migration re-adds the item columns from the default/first brand; brands beyond the first are lost.

CREATE TABLE "stock_item_brands" (
  "id" TEXT NOT NULL,
  "item_id" TEXT NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "description" VARCHAR(60),
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "estimated_unit_price_cents" INTEGER,
  "notes" TEXT,
  "archived_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_item_brands_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_item_brands_price_check" CHECK ("estimated_unit_price_cents" IS NULL OR ("estimated_unit_price_cents" >= 0 AND "estimated_unit_price_cents" <= 99999999))
);
CREATE INDEX "stock_item_brands_item_id_idx" ON "stock_item_brands"("item_id");
CREATE UNIQUE INDEX "stock_item_brands_default_key" ON "stock_item_brands"("item_id") WHERE "is_default";
CREATE UNIQUE INDEX "stock_item_brands_name_key" ON "stock_item_brands"("item_id", lower("name"), coalesce(lower("description"), '')) WHERE "archived_at" IS NULL;
ALTER TABLE "stock_item_brands" ADD CONSTRAINT "stock_item_brands_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "stock_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "stock_brand_barcodes" (
  "id" TEXT NOT NULL,
  "brand_id" TEXT NOT NULL,
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "code" VARCHAR(64) NOT NULL,
  CONSTRAINT "stock_brand_barcodes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "stock_brand_barcodes_brand_id_idx" ON "stock_brand_barcodes"("brand_id");
ALTER TABLE "stock_brand_barcodes" ADD CONSTRAINT "stock_brand_barcodes_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "stock_item_brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "stock_group_dismissals" (
  "id" TEXT NOT NULL,
  "owner" "OwnerType" NOT NULL,
  "owner_id" TEXT NOT NULL,
  "item_ids_hash" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_group_dismissals_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "stock_group_dismissals_owner_owner_id_item_ids_hash_key" ON "stock_group_dismissals"("owner", "owner_id", "item_ids_hash");

ALTER TABLE "stock_lots" ADD COLUMN "brand_id" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN "brand_id" TEXT;
ALTER TABLE "stock_price_history" ADD COLUMN "brand_id" TEXT;
ALTER TABLE "stock_purchase_rows" ADD COLUMN "brand_id" TEXT;

-- Backfill (FR 30): one brand per item, named after the old brand ("Sem marca" default when null).
INSERT INTO "stock_item_brands" ("id", "item_id", "name", "is_default", "estimated_unit_price_cents")
SELECT gen_random_uuid()::text, "id", coalesce(nullif(left(btrim("brand"), 60), ''), 'Sem marca'),
  nullif(btrim(coalesce("brand", '')), '') IS NULL, "estimated_unit_price_cents"
FROM "stock_items";

INSERT INTO "stock_brand_barcodes" ("id", "brand_id", "owner", "owner_id", "code")
SELECT gen_random_uuid()::text, b."id", i."owner", i."owner_id", i."barcode"
FROM "stock_items" i JOIN "stock_item_brands" b ON b."item_id" = i."id"
WHERE i."barcode" IS NOT NULL;

UPDATE "stock_lots" l SET "brand_id" = b."id" FROM "stock_item_brands" b WHERE b."item_id" = l."item_id";
UPDATE "stock_movements" m SET "brand_id" = b."id" FROM "stock_item_brands" b WHERE b."item_id" = m."item_id";
UPDATE "stock_price_history" h SET "brand_id" = b."id" FROM "stock_item_brands" b WHERE b."item_id" = h."item_id";
UPDATE "stock_purchase_rows" r SET "brand_id" = b."id" FROM "stock_item_brands" b WHERE b."item_id" = r."item_id";

ALTER TABLE "stock_lots" ALTER COLUMN "brand_id" SET NOT NULL;
ALTER TABLE "stock_price_history" ALTER COLUMN "brand_id" SET NOT NULL;

ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "stock_item_brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "stock_item_brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "stock_price_history" ADD CONSTRAINT "stock_price_history_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "stock_item_brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_purchase_rows" ADD CONSTRAINT "stock_purchase_rows_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "stock_item_brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "stock_lots_item_id_brand_id_idx" ON "stock_lots"("item_id", "brand_id");
DROP INDEX IF EXISTS "stock_price_history_item_market_date_idx";
CREATE INDEX "stock_price_history_brand_market_date_idx" ON "stock_price_history"("brand_id", "market_id", "date" DESC);
CREATE INDEX "stock_price_history_brand_date_idx" ON "stock_price_history"("brand_id", "date" DESC);

-- Search (FR 29) matches brand name, description and barcode: trigram index on the brand text.
CREATE INDEX "stock_item_brands_name_trgm_idx" ON "stock_item_brands" USING gin (
  (immutable_unaccent(lower("name" || ' ' || coalesce("description", '')))) gin_trgm_ops
);

-- The item name index no longer includes the brand (it moved to the brand table).
DROP INDEX IF EXISTS "stock_items_name_trgm_idx";
DROP INDEX IF EXISTS "stock_items_owner_barcode_key";
ALTER TABLE "stock_items" DROP CONSTRAINT IF EXISTS "stock_items_estimated_price_check";
ALTER TABLE "stock_items" DROP COLUMN "brand", DROP COLUMN "barcode", DROP COLUMN "estimated_unit_price_cents";
CREATE INDEX "stock_items_name_trgm_idx" ON "stock_items" USING gin (
  (immutable_unaccent(lower("description"))) gin_trgm_ops
);
