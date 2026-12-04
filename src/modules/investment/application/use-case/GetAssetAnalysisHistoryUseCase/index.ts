import { Inject } from '@nestjs/common';

import {
  GetAnalysisHistoryInput,
  GetAnalysisHistorySchema,
} from '@investment/application/dto/Analysis';
import { loadReadableAsset } from '@investment/application/service/AnalysisAccess';
import {
  IAnalysisRepository,
  IInvestmentRepository,
  MatrixReviewRow,
} from '@investment/domain/repository';
import {
  buildGrid,
  HistoryColumn,
  HistoryReview,
  HistoryRow,
} from '@investment/domain/service/MatrixHistory';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const HISTORY_PAGE_SIZE = 5;

export interface AnalysisHistoryResult {
  columns: HistoryColumn[];
  nextCursor: null | string;
  rows: HistoryRow[];
  totalReviews: number;
}

function decodeCursor(cursor: string): { id: string; reviewedOn: string } | undefined {
  const [reviewedOn, id] = Buffer.from(cursor, 'base64url').toString().split('|');

  return reviewedOn && id && /^\d{4}-\d{2}-\d{2}$/.test(reviewedOn)
    ? { id, reviewedOn }
    : undefined;
}
function encodeCursor(review: MatrixReviewRow): string {
  return Buffer.from(`${review.reviewedOn}|${review.reviewId}`).toString('base64url');
}
function toReview(row: MatrixReviewRow): HistoryReview {
  return {
    byName: row.byName,
    failed: row.failed,
    note: row.note,
    reviewedOn: row.reviewedOn,
    reviewId: row.reviewId,
    score: row.score,
  };
}

// Spec 142 FR 20-21, 28: the question × review grid, five reviews per page (newest first, keyset). The review right
// after the page is read as well: it only tells which cells of the oldest column changed and whether there is a next page.
export class GetAssetAnalysisHistoryUseCase implements UseCaseWithParams<
  GetAnalysisHistoryInput,
  AnalysisHistoryResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository,
  ) {}

  async execute(params: GetAnalysisHistoryInput): Promise<AnalysisHistoryResult> {
    const input = validate(GetAnalysisHistorySchema, params);
    const asset = await loadReadableAsset(this.investment, input.accessibleOwners, input.id);
    const after = input.cursor ? decodeCursor(input.cursor) : undefined;
    const [fetched, totalReviews] = await Promise.all([
      this.analysis.findMatrixReviews(asset.id, after, HISTORY_PAGE_SIZE + 1),
      this.analysis.countMatrixReviews(asset.id),
    ]);
    const page = fetched.slice(0, HISTORY_PAGE_SIZE);
    const next = fetched[HISTORY_PAGE_SIZE];
    const last = page[page.length - 1];
    const answers = await this.analysis.findAnswers(fetched.map((review) => review.reviewId));
    const grid = buildGrid(page.map(toReview), next ? toReview(next) : undefined, answers, {
      changedOnly: input.changedOnly,
      groupId: input.groupId,
    });

    return {
      ...grid,
      nextCursor: next && last ? encodeCursor(last) : null,
      totalReviews,
    };
  }
}
