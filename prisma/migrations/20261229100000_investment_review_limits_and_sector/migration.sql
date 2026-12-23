-- Spec 170: optional per-asset limits (allocation settings and class targets) and a sector per asset.
CREATE TYPE "InvestmentSectorSource" AS ENUM ('AUTO', 'MANUAL');

ALTER TABLE "investment_assets" ADD COLUMN "sector" VARCHAR(60);
ALTER TABLE "investment_assets" ADD COLUMN "sector_source" "InvestmentSectorSource";
ALTER TABLE "investment_assets" ADD CONSTRAINT "investment_assets_sector_source_check" CHECK (("sector" IS NULL) = ("sector_source" IS NULL));

ALTER TABLE "investment_contribution_settings" ADD COLUMN "max_asset_portfolio_bp" SMALLINT;
ALTER TABLE "investment_contribution_settings" ADD CONSTRAINT "investment_contribution_settings_max_asset_check" CHECK ("max_asset_portfolio_bp" IS NULL OR ("max_asset_portfolio_bp" >= 1 AND "max_asset_portfolio_bp" <= 10000));

ALTER TABLE "investment_allocation_targets" ADD COLUMN "max_asset_in_class_bp" SMALLINT;
ALTER TABLE "investment_allocation_targets" ADD CONSTRAINT "investment_allocation_targets_max_asset_check" CHECK ("max_asset_in_class_bp" IS NULL OR ("max_asset_in_class_bp" >= 1 AND "max_asset_in_class_bp" <= 10000));
