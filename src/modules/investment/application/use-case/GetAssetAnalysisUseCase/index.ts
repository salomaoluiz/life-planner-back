import { Inject } from '@nestjs/common';

import { AssetAnalysisInput, AssetAnalysisSchema } from '@investment/application/dto/Analysis';
import { loadReadableAsset } from '@investment/application/service/AnalysisAccess';
import {
  MatrixFailingQuestion,
  MatrixGroupResult,
  ReviewAnswerEntity,
} from '@investment/domain/entity/AnalysisEntity';
import { AnalysisGroupKind } from '@investment/domain/enum';
import { IAnalysisRepository, IInvestmentRepository } from '@investment/domain/repository';
import { isAllowedForClass } from '@investment/domain/service/AnalysisGroupRules';
import { computeMatrix } from '@investment/domain/service/MatrixScore';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const EVOLUTION_REVIEWS = 12;

export interface AnalysisBlockResult {
  changes: { after: string; before: string; groupName: string; questionText: string }[];
  evolution: { failed: boolean; reviewedOn: string; score: null | number }[];
  groups: {
    id: string;
    kind: AnalysisGroupKind;
    linked: boolean;
    name: string;
    weight: null | number;
  }[];
  latest: {
    answered: number;
    byName: string;
    failed: boolean;
    failingQuestions: MatrixFailingQuestion[];
    perGroup: MatrixGroupResult[];
    previousReviewedOn: null | string;
    reviewedOn: string;
    reviewId: string;
    score: null | number;
    total: number;
  } | null;
  totalReviews: number;
}

function keyOf(row: ReviewAnswerEntity): string {
  return row.questionId ?? `${row.groupName}|${row.questionText}`;
}

// Spec 142 FR 22, 27: the "Analysis" block of the asset detail. Reads: groups of the owner, the links of the asset, the
// last 12 matrix reviews and the answers of the last two (a fifth read counts the reviews only when the 12 are full).
export class GetAssetAnalysisUseCase implements UseCaseWithParams<
  AssetAnalysisInput,
  AnalysisBlockResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository,
  ) {}

  async execute(params: AssetAnalysisInput): Promise<AnalysisBlockResult> {
    const input = validate(AssetAnalysisSchema, params);
    const asset = await loadReadableAsset(this.investment, input.accessibleOwners, input.id);
    const [available, linked, reviews] = await Promise.all([
      this.analysis.findGroups(asset, false),
      this.analysis.findAssetGroups(asset.id),
      this.analysis.findMatrixReviews(asset.id, undefined, EVOLUTION_REVIEWS),
    ]);
    const linkedIds = new Set(linked.map((group) => group.id));
    const [latest, previous] = reviews;
    const answers = latest
      ? await this.analysis.findAnswers(
          previous ? [latest.reviewId, previous.reviewId] : [latest.reviewId],
        )
      : [];
    const totalReviews =
      reviews.length < EVOLUTION_REVIEWS
        ? reviews.length
        : await this.analysis.countMatrixReviews(asset.id);
    const result = latest
      ? computeMatrix(answers.filter((row) => row.reviewId === latest.reviewId))
      : undefined;

    return {
      changes: previous && latest ? changesOf(answers, latest.reviewId, previous.reviewId) : [],
      evolution: reviews
        .map((review) => ({
          failed: review.failed,
          reviewedOn: review.reviewedOn,
          score: review.score,
        }))
        .reverse(),
      groups: available
        .filter((group) => isAllowedForClass(group, asset.assetClass))
        .map((group) => ({
          id: group.id,
          kind: group.kind,
          linked: linkedIds.has(group.id),
          name: group.name,
          weight: group.weight,
        })),
      latest:
        latest && result
          ? {
              answered: latest.answered,
              byName: latest.byName,
              failed: latest.failed,
              failingQuestions: result.failingQuestions,
              perGroup: result.perGroup,
              previousReviewedOn: previous?.reviewedOn ?? null,
              reviewedOn: latest.reviewedOn,
              reviewId: latest.reviewId,
              score: latest.score,
              total: latest.total,
            }
          : null,
      totalReviews,
    };
  }
}

function changesOf(answers: ReviewAnswerEntity[], latestId: string, previousId: string) {
  const before = new Map(
    answers.filter((row) => row.reviewId === previousId).map((row) => [keyOf(row), row]),
  );

  return answers
    .filter((row) => row.reviewId === latestId)
    .flatMap((row) => {
      const old = before.get(keyOf(row));

      return old && (old.answer ?? 'BLANK') !== (row.answer ?? 'BLANK')
        ? [
            {
              after: row.answer ?? 'BLANK',
              before: old.answer ?? 'BLANK',
              groupName: row.groupName,
              questionText: row.questionText,
            },
          ]
        : [];
    });
}
