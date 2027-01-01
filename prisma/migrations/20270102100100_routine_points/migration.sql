-- Spec 189: points and rewards between adults. Additive only (one nullable column, three tables, one enum); no backfill: a mark
-- written before a family turned points on never counts.
-- Rollback: DROP TABLE routine_reward_redemptions; DROP TABLE routine_rewards; DROP TABLE routine_points_settings;
-- DROP TYPE "RoutineRedemptionStatus"; DROP INDEX routine_task_marks_points_idx; ALTER TABLE routine_task_marks DROP COLUMN points
-- (the enum values added by 20270102100000_routine_points_enums stay).

CREATE TYPE "RoutineRedemptionStatus" AS ENUM ('REQUESTED', 'CONFIRMED', 'REFUSED', 'CANCELLED');

-- The points a DONE mark earned its done_by (table 5/10/20/35/50), stored at write time; null = none (off, personal, skipped).
ALTER TABLE "routine_task_marks" ADD COLUMN "points" SMALLINT;
ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_points_check"
  CHECK ("points" IS NULL OR "points" IN (5, 10, 20, 35, 50));
CREATE INDEX "routine_task_marks_points_idx" ON "routine_task_marks"("done_by_id", "done_on") WHERE "points" IS NOT NULL;

CREATE TABLE "routine_points_settings" (
  "family_id" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "enabled_at" TIMESTAMPTZ(6),
  "enabled_by_id" TEXT,
  "goal_points" INTEGER,
  "goal_reward" VARCHAR(80),
  "goal_updated_by_id" TEXT,
  "goal_updated_at" TIMESTAMPTZ(6),
  "goal_reached_month" CHAR(7),
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_points_settings_pkey" PRIMARY KEY ("family_id"),
  CONSTRAINT "routine_points_settings_goal_range_check"
    CHECK ("goal_points" IS NULL OR ("goal_points" BETWEEN 1 AND 1000000)),
  CONSTRAINT "routine_points_settings_goal_pair_check"
    CHECK (("goal_points" IS NULL) = ("goal_reward" IS NULL))
);

CREATE TABLE "routine_rewards" (
  "id" TEXT NOT NULL,
  "family_id" TEXT NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "name_key" VARCHAR(60) NOT NULL,
  "points" INTEGER NOT NULL,
  "description" VARCHAR(200),
  "position" INTEGER NOT NULL,
  "created_by_id" TEXT,
  "archived_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_rewards_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_rewards_points_check" CHECK ("points" BETWEEN 1 AND 100000)
);

CREATE TABLE "routine_reward_redemptions" (
  "id" TEXT NOT NULL,
  "family_id" TEXT NOT NULL,
  "reward_id" TEXT,
  "reward_name" VARCHAR(60) NOT NULL,
  "points" INTEGER NOT NULL,
  "requested_by_id" TEXT,
  "requested_by_name" VARCHAR(120) NOT NULL,
  "note" VARCHAR(200),
  "status" "RoutineRedemptionStatus" NOT NULL,
  "resolution" VARCHAR(20),
  "resolved_by_id" TEXT,
  "resolved_by_name" VARCHAR(120),
  "refuse_reason" VARCHAR(200),
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "routine_reward_redemptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_reward_redemptions_points_check" CHECK ("points" > 0),
  CONSTRAINT "routine_reward_redemptions_resolution_check" CHECK ("resolution" IS NULL OR "resolution" = 'MEMBER_LEFT')
);

-- One active reward per accent- and case-insensitive name in a family.
CREATE UNIQUE INDEX "routine_rewards_family_name_active_key"
  ON "routine_rewards"("family_id", "name_key") WHERE "archived_at" IS NULL;
CREATE INDEX "routine_rewards_family_id_archived_at_idx" ON "routine_rewards"("family_id", "archived_at");
CREATE INDEX "routine_reward_redemptions_family_id_status_created_at_idx"
  ON "routine_reward_redemptions"("family_id", "status", "created_at" DESC);
CREATE INDEX "routine_reward_redemptions_requested_by_id_created_at_id_idx"
  ON "routine_reward_redemptions"("requested_by_id", "created_at" DESC, "id");

ALTER TABLE "routine_points_settings" ADD CONSTRAINT "routine_points_settings_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_points_settings" ADD CONSTRAINT "routine_points_settings_enabled_by_id_fkey"
  FOREIGN KEY ("enabled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_points_settings" ADD CONSTRAINT "routine_points_settings_goal_updated_by_id_fkey"
  FOREIGN KEY ("goal_updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_rewards" ADD CONSTRAINT "routine_rewards_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_rewards" ADD CONSTRAINT "routine_rewards_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_reward_redemptions" ADD CONSTRAINT "routine_reward_redemptions_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_reward_redemptions" ADD CONSTRAINT "routine_reward_redemptions_reward_id_fkey"
  FOREIGN KEY ("reward_id") REFERENCES "routine_rewards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_reward_redemptions" ADD CONSTRAINT "routine_reward_redemptions_requested_by_id_fkey"
  FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_reward_redemptions" ADD CONSTRAINT "routine_reward_redemptions_resolved_by_id_fkey"
  FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
