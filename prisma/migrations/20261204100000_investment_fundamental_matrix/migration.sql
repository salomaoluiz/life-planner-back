-- Spec 142: Fundamental matrix. Analysis groups and questions per owner, the groups of each asset and the answers of
-- every review (immutable, with the snapshot of the question and the group).
CREATE TYPE "AnalysisGroupKind" AS ENUM ('WEIGHTED', 'ELIMINATORY');
CREATE TYPE "AnalysisAnswer" AS ENUM ('YES', 'NO', 'UNKNOWN');

CREATE TABLE "investment_analysis_groups" (
    "id" TEXT NOT NULL,
    "owner" "OwnerType" NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "kind" "AnalysisGroupKind" NOT NULL,
    "weight" SMALLINT,
    "position" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "investment_analysis_groups_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "investment_analysis_groups_weight_check" CHECK (
      ("kind" = 'WEIGHTED' AND "weight" BETWEEN 1 AND 10) OR ("kind" = 'ELIMINATORY' AND "weight" IS NULL)
    )
);
CREATE INDEX "investment_analysis_groups_owner_owner_id_position_idx" ON "investment_analysis_groups"("owner", "owner_id", "position");
CREATE UNIQUE INDEX "investment_analysis_groups_owner_name_key" ON "investment_analysis_groups"("owner", "owner_id", lower("name")) WHERE "archived_at" IS NULL;

CREATE TABLE "investment_analysis_group_classes" (
    "group_id" TEXT NOT NULL,
    "asset_class" "InvestmentAssetClass" NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "investment_analysis_group_classes_pkey" PRIMARY KEY ("group_id", "asset_class")
);
ALTER TABLE "investment_analysis_group_classes" ADD CONSTRAINT "investment_analysis_group_classes_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "investment_analysis_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "investment_analysis_questions" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "text" VARCHAR(300) NOT NULL,
    "hint" VARCHAR(500),
    "position" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "investment_analysis_questions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "investment_analysis_questions_group_id_position_idx" ON "investment_analysis_questions"("group_id", "position");
ALTER TABLE "investment_analysis_questions" ADD CONSTRAINT "investment_analysis_questions_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "investment_analysis_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "investment_asset_analysis_groups" (
    "asset_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "investment_asset_analysis_groups_pkey" PRIMARY KEY ("asset_id", "group_id")
);
CREATE INDEX "investment_asset_analysis_groups_group_id_idx" ON "investment_asset_analysis_groups"("group_id");
ALTER TABLE "investment_asset_analysis_groups" ADD CONSTRAINT "investment_asset_analysis_groups_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "investment_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "investment_asset_analysis_groups" ADD CONSTRAINT "investment_asset_analysis_groups_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "investment_analysis_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "investment_asset_reviews" ADD COLUMN "matrix_score" SMALLINT;
ALTER TABLE "investment_asset_reviews" ADD COLUMN "matrix_failed" BOOLEAN;
ALTER TABLE "investment_asset_reviews" ADD COLUMN "matrix_answered" SMALLINT;
ALTER TABLE "investment_asset_reviews" ADD COLUMN "matrix_total" SMALLINT;
ALTER TABLE "investment_asset_reviews" ADD CONSTRAINT "investment_asset_reviews_matrix_score_check" CHECK ("matrix_score" IS NULL OR ("matrix_score" >= 0 AND "matrix_score" <= 100));

CREATE TABLE "investment_review_answers" (
    "id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "question_id" TEXT,
    "group_id" TEXT,
    "answer" "AnalysisAnswer",
    "question_text" VARCHAR(300) NOT NULL,
    "question_hint" VARCHAR(500),
    "question_position" INTEGER NOT NULL,
    "group_name" VARCHAR(80) NOT NULL,
    "group_kind" "AnalysisGroupKind" NOT NULL,
    "group_weight" SMALLINT,
    "group_position" INTEGER NOT NULL,
    CONSTRAINT "investment_review_answers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "investment_review_answers_review_id_question_id_key" ON "investment_review_answers"("review_id", "question_id");
CREATE INDEX "investment_review_answers_question_id_review_id_idx" ON "investment_review_answers"("question_id", "review_id");
ALTER TABLE "investment_review_answers" ADD CONSTRAINT "investment_review_answers_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "investment_asset_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "investment_review_answers" ADD CONSTRAINT "investment_review_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "investment_analysis_questions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "investment_review_answers" ADD CONSTRAINT "investment_review_answers_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "investment_analysis_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
