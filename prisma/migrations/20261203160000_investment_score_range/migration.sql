-- Spec 139: the asset score goes from 0..10 to 0..100.
ALTER TABLE "investment_assets" DROP CONSTRAINT "investment_assets_score_check";
ALTER TABLE "investment_assets" ADD CONSTRAINT "investment_assets_score_check" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= 100));
