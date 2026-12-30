-- Spec 177: requests to take or swap one routine occurrence, their dismissals and the per-date turn overrides. Additive only.
-- Rollback: DROP TABLE routine_task_turn_overrides; DROP TABLE routine_swap_request_dismissals; DROP TABLE routine_swap_requests;
-- DROP TYPE "RoutineTurnOverrideSource"; DROP TYPE "RoutineSwapResolution"; DROP TYPE "RoutineSwapStatus"; DROP TYPE "RoutineSwapKind"
-- (the enum values added by 20261231100700_routine_swap_enums stay).

CREATE TYPE "RoutineSwapKind" AS ENUM ('PASS', 'SWAP');
CREATE TYPE "RoutineSwapStatus" AS ENUM ('OPEN', 'ACCEPTED', 'REFUSED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "RoutineSwapResolution" AS ENUM ('BY_REQUESTER', 'TASK_EDITED', 'MEMBER_LEFT', 'MARKED', 'SUPERSEDED', 'TIME');
CREATE TYPE "RoutineTurnOverrideSource" AS ENUM ('REQUEST', 'DIRECT');

CREATE TABLE "routine_swap_requests" (
  "id" TEXT NOT NULL,
  "family_id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "kind" "RoutineSwapKind" NOT NULL,
  "requester_id" TEXT,
  "target_user_id" TEXT,
  "swap_task_id" TEXT,
  "swap_due_date" DATE,
  "message" VARCHAR(200),
  "status" "RoutineSwapStatus" NOT NULL,
  "resolution" "RoutineSwapResolution",
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_swap_requests_pkey" PRIMARY KEY ("id"),
  -- A SWAP always has a target and a counterpart; a PASS has no counterpart.
  CONSTRAINT "routine_swap_requests_kind_chk" CHECK (
    ("kind" = 'SWAP' AND "swap_task_id" IS NOT NULL AND "swap_due_date" IS NOT NULL AND "target_user_id" IS NOT NULL)
    OR ("kind" = 'PASS' AND "swap_task_id" IS NULL AND "swap_due_date" IS NULL)
  )
);

CREATE TABLE "routine_swap_request_dismissals" (
  "request_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "routine_swap_request_dismissals_pkey" PRIMARY KEY ("request_id", "user_id")
);

CREATE TABLE "routine_task_turn_overrides" (
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "user_id" TEXT NOT NULL,
  "previous_user_id" TEXT,
  "source" "RoutineTurnOverrideSource" NOT NULL,
  "request_id" TEXT,
  "changed_by_id" TEXT,
  "reason" VARCHAR(200),
  "changed_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_task_turn_overrides_pkey" PRIMARY KEY ("task_id", "due_date")
);

-- One OPEN request per main occurrence; the swap side is checked by the use case under the task locks.
CREATE UNIQUE INDEX "routine_swap_requests_open_task_due_key"
  ON "routine_swap_requests"("task_id", "due_date") WHERE "status" = 'OPEN';
CREATE INDEX "routine_swap_requests_open_swap_idx"
  ON "routine_swap_requests"("swap_task_id", "swap_due_date") WHERE "status" = 'OPEN';
CREATE INDEX "routine_swap_requests_family_id_status_idx" ON "routine_swap_requests"("family_id", "status");
CREATE INDEX "routine_swap_requests_target_user_id_status_idx" ON "routine_swap_requests"("target_user_id", "status");
CREATE INDEX "routine_swap_request_dismissals_user_id_idx" ON "routine_swap_request_dismissals"("user_id");
CREATE INDEX "routine_task_turn_overrides_user_id_idx" ON "routine_task_turn_overrides"("user_id");

ALTER TABLE "routine_swap_requests" ADD CONSTRAINT "routine_swap_requests_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_swap_requests" ADD CONSTRAINT "routine_swap_requests_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_swap_requests" ADD CONSTRAINT "routine_swap_requests_swap_task_id_fkey"
  FOREIGN KEY ("swap_task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_swap_requests" ADD CONSTRAINT "routine_swap_requests_requester_id_fkey"
  FOREIGN KEY ("requester_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_swap_requests" ADD CONSTRAINT "routine_swap_requests_target_user_id_fkey"
  FOREIGN KEY ("target_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_swap_requests" ADD CONSTRAINT "routine_swap_requests_resolved_by_id_fkey"
  FOREIGN KEY ("resolved_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "routine_swap_request_dismissals" ADD CONSTRAINT "routine_swap_request_dismissals_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "routine_swap_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_swap_request_dismissals" ADD CONSTRAINT "routine_swap_request_dismissals_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "routine_task_turn_overrides" ADD CONSTRAINT "routine_task_turn_overrides_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_turn_overrides" ADD CONSTRAINT "routine_task_turn_overrides_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_task_turn_overrides" ADD CONSTRAINT "routine_task_turn_overrides_previous_user_id_fkey"
  FOREIGN KEY ("previous_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_task_turn_overrides" ADD CONSTRAINT "routine_task_turn_overrides_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "routine_swap_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_task_turn_overrides" ADD CONSTRAINT "routine_task_turn_overrides_changed_by_id_fkey"
  FOREIGN KEY ("changed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
