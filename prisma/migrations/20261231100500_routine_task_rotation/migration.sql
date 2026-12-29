-- Spec 175: rotation between the members of a family routine task (2 to 20, ordered; unit occurrence, week or month).
-- Additive only: two types, two tables, two columns. The members unique (task_id, position) is DEFERRABLE INITIALLY
-- DEFERRED so a reorder can rewrite the positions inside one transaction.
-- Rollback: ALTER TABLE routine_task_marks DROP COLUMN turn_user_id; DROP TABLE routine_task_rotation_members;
-- DROP TABLE routine_task_rotations; ALTER TABLE routine_tasks DROP COLUMN assignment_mode;
-- DROP TYPE "RoutineRotationUnit"; DROP TYPE "RoutineAssignmentMode".

CREATE TYPE "RoutineAssignmentMode" AS ENUM ('ASSIGNEES', 'ROTATION');
CREATE TYPE "RoutineRotationUnit" AS ENUM ('OCCURRENCE', 'WEEK', 'MONTH');

ALTER TABLE "routine_tasks" ADD COLUMN "assignment_mode" "RoutineAssignmentMode" NOT NULL DEFAULT 'ASSIGNEES';

CREATE TABLE "routine_task_rotations" (
  "task_id" TEXT NOT NULL,
  "unit" "RoutineRotationUnit" NOT NULL,
  "anchor_date" DATE NOT NULL,
  "anchor_position" SMALLINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_task_rotations_pkey" PRIMARY KEY ("task_id"),
  CONSTRAINT "routine_task_rotations_anchor_position_chk" CHECK ("anchor_position" BETWEEN 0 AND 19)
);

CREATE TABLE "routine_task_rotation_members" (
  "task_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "position" SMALLINT NOT NULL,

  CONSTRAINT "routine_task_rotation_members_pkey" PRIMARY KEY ("task_id", "user_id"),
  CONSTRAINT "routine_task_rotation_members_position_chk" CHECK ("position" BETWEEN 0 AND 19),
  CONSTRAINT "routine_task_rotation_members_task_id_position_key"
    UNIQUE ("task_id", "position") DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX "routine_task_rotation_members_user_id_idx" ON "routine_task_rotation_members"("user_id");

ALTER TABLE "routine_task_rotations" ADD CONSTRAINT "routine_task_rotations_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_rotation_members" ADD CONSTRAINT "routine_task_rotation_members_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_task_rotations"("task_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_rotation_members" ADD CONSTRAINT "routine_task_rotation_members_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The person whose turn it was when the occurrence was marked (kept even if the rotation changes later).
ALTER TABLE "routine_task_marks" ADD COLUMN "turn_user_id" TEXT;
ALTER TABLE "routine_task_marks" ADD CONSTRAINT "routine_task_marks_turn_user_id_fkey"
  FOREIGN KEY ("turn_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "routine_task_marks_turn_user_id_idx" ON "routine_task_marks"("turn_user_id");
