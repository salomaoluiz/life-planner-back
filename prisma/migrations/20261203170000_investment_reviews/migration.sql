-- Spec 141: spaced reviews. Review window per owner, the agenda columns on assets and the immutable reviews.
CREATE TABLE "investment_review_settings" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "window_months" SMALLINT NOT NULL DEFAULT 6,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "investment_review_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "investment_review_settings_window_check" CHECK ("window_months" >= 1 AND "window_months" <= 24)
);
CREATE UNIQUE INDEX "investment_review_settings_owner_owner_id_key" ON "investment_review_settings"("owner", "owner_id");

ALTER TABLE "investment_assets" ADD COLUMN "next_review_on" DATE;
ALTER TABLE "investment_assets" ADD COLUMN "entered_agenda_on" DATE;
ALTER TABLE "investment_assets" ADD COLUMN "postponed_from_on" DATE;
ALTER TABLE "investment_assets" ADD COLUMN "postponed_at" TIMESTAMPTZ(6);
CREATE INDEX "investment_assets_owner_next_review_idx" ON "investment_assets"("owner", "owner_id", "next_review_on") WHERE "next_review_on" IS NOT NULL;

CREATE TABLE "investment_asset_reviews" (
    "id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "reviewed_on" DATE NOT NULL,
    "reviewed_by_user_id" TEXT,
    "reviewed_by_name" VARCHAR(100) NOT NULL,
    "note" TEXT,
    "quantity" DECIMAL(18,8),
    "unit_price_cents" BIGINT,
    "current_value_cents" BIGINT NOT NULL,
    "cost_cents" BIGINT NOT NULL,
    "result_bp" INTEGER,
    "portfolio_bp" INTEGER,
    "score" SMALLINT,
    "currency" VARCHAR(3) NOT NULL,
    "quote_as_of" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "investment_asset_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "investment_asset_reviews_note_check" CHECK ("note" IS NULL OR char_length("note") <= 1000),
    CONSTRAINT "investment_asset_reviews_score_check" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= 100))
);
CREATE INDEX "investment_asset_reviews_asset_id_reviewed_on_id_idx" ON "investment_asset_reviews"("asset_id", "reviewed_on" DESC, "id" DESC);
ALTER TABLE "investment_asset_reviews" ADD CONSTRAINT "investment_asset_reviews_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "investment_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "investment_asset_reviews" ADD CONSTRAINT "investment_asset_reviews_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
