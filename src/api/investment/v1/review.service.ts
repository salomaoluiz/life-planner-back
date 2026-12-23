import { Injectable } from '@nestjs/common';

import {
  AssetReviewsOutputType,
  MarkReviewedOutputType,
  PostponeOutputType,
  ReviewApiType,
  ReviewContextOutputType,
  ReviewSettingsOutputType,
  ReviewsOutputType,
  ReviewsSummaryOutputType,
  UndoOutputType,
} from '@api/investment/v1/dto/review.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { todayInSaoPaulo } from '@investment/application/service/Today';
import { GetAssetReviewsUseCase } from '@investment/application/use-case/GetAssetReviewsUseCase';
import { GetReviewContextUseCase } from '@investment/application/use-case/GetReviewContextUseCase';
import { GetReviewsSummaryUseCase } from '@investment/application/use-case/GetReviewsSummaryUseCase';
import { GetReviewsUseCase } from '@investment/application/use-case/GetReviewsUseCase';
import { MarkAssetReviewedUseCase } from '@investment/application/use-case/MarkAssetReviewedUseCase';
import { PostponeReviewUseCase } from '@investment/application/use-case/PostponeReviewUseCase';
import { SetReviewSettingsUseCase } from '@investment/application/use-case/SetReviewSettingsUseCase';
import { UndoPostponeReviewUseCase } from '@investment/application/use-case/UndoPostponeReviewUseCase';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ReviewEntity } from '@investment/domain/entity/ReviewEntity';
import { AnalysisAnswer } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

function toReviewOutput(review: ReviewEntity): ReviewApiType {
  return {
    byName: review.byName,
    id: review.id,
    matrix: review.matrix ? { failed: review.matrix.failed, score: review.matrix.score } : null,
    note: review.note,
    reviewedOn: review.reviewedOn,
    snapshot: { ...review.snapshot, quoteAsOf: review.snapshot.quoteAsOf?.toISOString() ?? null },
  };
}

// Spec 141: the API only validates and aggregates; the rules live in the use cases. `today` defaults to São Paulo.
@Injectable()
export class ReviewService {
  constructor(
    private readonly getReviewsUseCase: GetReviewsUseCase,
    private readonly getReviewsSummaryUseCase: GetReviewsSummaryUseCase,
    private readonly setReviewSettingsUseCase: SetReviewSettingsUseCase,
    private readonly markAssetReviewedUseCase: MarkAssetReviewedUseCase,
    private readonly postponeReviewUseCase: PostponeReviewUseCase,
    private readonly undoPostponeReviewUseCase: UndoPostponeReviewUseCase,
    private readonly getAssetReviewsUseCase: GetAssetReviewsUseCase,
    private readonly getReviewContextUseCase: GetReviewContextUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly findUserByIdUseCase: FindUserByIdUseCase,
  ) {}

  async get(userId: string, ownerId: string, today?: string): Promise<ReviewsOutputType> {
    const result = await this.getReviewsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      ownerId,
      today: today ?? todayInSaoPaulo(),
    });
    const { featured } = result;

    return {
      ...result,
      featured: featured
        ? {
            ...featured,
            asset: { ...featured.asset, assetClass: featured.asset.assetClass as never },
            lastReview: featured.lastReview ? toReviewOutput(featured.lastReview) : null,
          }
        : null,
      queue: result.queue as ReviewsOutputType['queue'],
      quotes: { ...result.quotes, asOf: result.quotes.asOf?.toISOString() ?? null },
    };
  }

  async getAssetReviews(
    userId: string,
    id: string,
    cursor?: string,
  ): Promise<AssetReviewsOutputType> {
    const result = await this.getAssetReviewsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      cursor,
      id,
    });

    return { ...result, items: result.items.map(toReviewOutput) };
  }

  // Spec 170 section 7: stored data only; `today` defaults to São Paulo.
  async getContext(userId: string, id: string, today?: string): Promise<ReviewContextOutputType> {
    const result = await this.getReviewContextUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      today: today ?? todayInSaoPaulo(),
    });

    return {
      ...result,
      quotes: { ...result.quotes, asOf: result.quotes.asOf?.toISOString() ?? null },
      sector: { ...result.sector, source: result.sector.source as 'AUTO' | 'MANUAL' | null },
    };
  }

  async getSummary(
    userId: string,
    ownerId: string | undefined,
    today?: string,
  ): Promise<ReviewsSummaryOutputType> {
    return this.getReviewsSummaryUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      ownerId,
      today: today ?? todayInSaoPaulo(),
    });
  }

  async markReviewed(
    userId: string,
    id: string,
    body: {
      answers?: { answer: AnalysisAnswer | null; questionId: string }[];
      note?: null | string;
      score?: null | number;
      today?: string;
    },
  ): Promise<MarkReviewedOutputType> {
    const user = await this.findUserByIdUseCase.execute({ id: userId });
    const result = await this.markAssetReviewedUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      answers: body.answers,
      id,
      note: body.note,
      reviewerId: userId,
      reviewerName: user.name,
      score: body.score,
      today: body.today ?? todayInSaoPaulo(),
    });

    return {
      matrix: result.matrix
        ? {
            answered: result.matrix.answered,
            failed: result.matrix.failed,
            perGroup: result.matrix.perGroup,
            score: result.matrix.score,
            total: result.matrix.total,
          }
        : null,
      nextReviewOn: result.nextReviewOn,
      review: toReviewOutput(result.review),
    };
  }

  async postpone(userId: string, id: string, today?: string): Promise<PostponeOutputType> {
    const result = await this.postponeReviewUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      today: today ?? todayInSaoPaulo(),
    });

    return { nextReviewOn: result.nextReviewOn, undoUntil: result.undoUntil.toISOString() };
  }

  async setSettings(
    userId: string,
    body: { enabled: boolean; ownerId: string; today?: string; windowMonths: number },
  ): Promise<ReviewSettingsOutputType> {
    return this.setReviewSettingsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      enabled: body.enabled,
      ownerId: body.ownerId,
      today: body.today ?? todayInSaoPaulo(),
      windowMonths: body.windowMonths,
    });
  }

  async undoPostpone(userId: string, id: string, today?: string): Promise<UndoOutputType> {
    return this.undoPostponeReviewUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      today: today ?? todayInSaoPaulo(),
    });
  }

  // Resolved on every request: the caller plus every family they own or joined.
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }
}
