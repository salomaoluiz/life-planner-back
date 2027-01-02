-- Spec 190: comments on a routine occurrence (task + date). Additive only (three tables); nothing to backfill.
-- Rollback: DROP TABLE routine_occurrence_comment_reads; DROP TABLE routine_occurrence_comment_mentions;
-- DROP TABLE routine_occurrence_comments (the enum values added by 20270103100000_routine_comment_enums stay).

CREATE TABLE "routine_occurrence_comments" (
  "id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "author_id" TEXT,
  "body" VARCHAR(4000) NOT NULL,
  "edited_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "routine_occurrence_comments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "routine_occurrence_comments_body_check" CHECK (char_length("body") BETWEEN 1 AND 4000)
);

CREATE TABLE "routine_occurrence_comment_mentions" (
  "comment_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,

  CONSTRAINT "routine_occurrence_comment_mentions_pkey" PRIMARY KEY ("comment_id", "user_id")
);

CREATE TABLE "routine_occurrence_comment_reads" (
  "task_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "user_id" TEXT NOT NULL,
  "last_read_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_occurrence_comment_reads_pkey" PRIMARY KEY ("task_id", "due_date", "user_id")
);

CREATE INDEX "routine_occurrence_comments_task_id_due_date_created_at_id_idx"
  ON "routine_occurrence_comments"("task_id", "due_date", "created_at", "id");
CREATE INDEX "routine_occurrence_comments_author_id_idx" ON "routine_occurrence_comments"("author_id");
CREATE INDEX "routine_occurrence_comment_mentions_user_id_idx" ON "routine_occurrence_comment_mentions"("user_id");
CREATE INDEX "routine_occurrence_comment_reads_user_id_idx" ON "routine_occurrence_comment_reads"("user_id");

ALTER TABLE "routine_occurrence_comments" ADD CONSTRAINT "routine_occurrence_comments_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_occurrence_comments" ADD CONSTRAINT "routine_occurrence_comments_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "routine_occurrence_comment_mentions" ADD CONSTRAINT "routine_occurrence_comment_mentions_comment_id_fkey"
  FOREIGN KEY ("comment_id") REFERENCES "routine_occurrence_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_occurrence_comment_mentions" ADD CONSTRAINT "routine_occurrence_comment_mentions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_occurrence_comment_reads" ADD CONSTRAINT "routine_occurrence_comment_reads_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "routine_occurrence_comment_reads" ADD CONSTRAINT "routine_occurrence_comment_reads_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
