-- Spec 139: asset score, class targets and simulator settings per owner.
ALTER TABLE "investment_assets" ADD COLUMN "score" SMALLINT;
ALTER TABLE "investment_assets" ADD CONSTRAINT "investment_assets_score_check" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= 10));

CREATE TABLE "investment_allocation_targets" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "asset_class" "InvestmentAssetClass" NOT NULL,
    "target_bp" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "investment_allocation_targets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "investment_allocation_targets_bp_check" CHECK ("target_bp" >= 1 AND "target_bp" <= 10000)
);
CREATE UNIQUE INDEX "investment_allocation_targets_owner_owner_id_asset_class_key" ON "investment_allocation_targets"("owner", "owner_id", "asset_class");

CREATE TABLE "investment_contribution_settings" (
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "max_assets" SMALLINT NOT NULL DEFAULT 2,
    "min_block_cents" BIGINT NOT NULL DEFAULT 50000,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "investment_contribution_settings_pkey" PRIMARY KEY ("owner", "owner_id"),
    CONSTRAINT "investment_contribution_settings_max_check" CHECK ("max_assets" >= 1 AND "max_assets" <= 3),
    CONSTRAINT "investment_contribution_settings_min_check" CHECK ("min_block_cents" >= 0)
);
