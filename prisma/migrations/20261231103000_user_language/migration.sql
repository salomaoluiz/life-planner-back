-- Fix 14: additive. The language the user chose in the app (null = never chosen). No backfill.
-- Rollback: ALTER TABLE "User" DROP CONSTRAINT "User_language_check", DROP COLUMN "language".
ALTER TABLE "User" ADD COLUMN "language" VARCHAR(5);
ALTER TABLE "User" ADD CONSTRAINT "User_language_check" CHECK ("language" IS NULL OR "language" IN ('en-US', 'pt-BR'));
