import { Inject, NotFoundException } from '@nestjs/common';

import { GetAssetReviewsInput, GetAssetReviewsSchema } from '@investment/application/dto/Review';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ReviewEntity } from '@investment/domain/entity/ReviewEntity';
import { IInvestmentRepository, IReviewRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const REVIEWS_PAGE_SIZE = 20;

export interface AssetReviewsResult {
  enabled: boolean;
  items: ReviewEntity[];
  nextCursor: null | string;
  nextReviewOn: null | string;
}

function decodeCursor(cursor: string): { id: string; reviewedOn: string } | undefined {
  const [reviewedOn, id] = Buffer.from(cursor, 'base64url').toString().split('|');

  return reviewedOn && id && /^\d{4}-\d{2}-\d{2}$/.test(reviewedOn)
    ? { id, reviewedOn }
    : undefined;
}
function encodeCursor(review: ReviewEntity): string {
  return Buffer.from(`${review.reviewedOn}|${review.id}`).toString('base64url');
}

// Spec 141 FR 17, 24: the history of one asset, newest first, keyset pages of 20. The first page also tells the next
// date of the asset for the "Reviews" block of the detail.
export class GetAssetReviewsUseCase implements UseCaseWithParams<
  GetAssetReviewsInput,
  AssetReviewsResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IReviewRepository') private readonly reviews: IReviewRepository,
  ) {}

  async execute(params: GetAssetReviewsInput): Promise<AssetReviewsResult> {
    const input = validate(GetAssetReviewsSchema, params);
    const asset = await this.investment.findAssetById(input.id);

    if (!asset || !hasOwnerAccess(input.accessibleOwners, asset)) {
      throw new NotFoundException();
    }

    const owner = { owner: asset.owner, ownerId: asset.ownerId };
    const after = input.cursor ? decodeCursor(input.cursor) : undefined;
    const rows = await this.reviews.findReviews(asset.id, after, REVIEWS_PAGE_SIZE + 1);
    const items = rows.slice(0, REVIEWS_PAGE_SIZE);
    const [settings, agenda] = input.cursor
      ? [undefined, []]
      : await Promise.all([this.reviews.findSettings(owner), this.reviews.findAgenda([owner])]);
    const last = items[items.length - 1];

    return {
      enabled: settings?.enabled ?? false,
      items,
      nextCursor: rows.length > REVIEWS_PAGE_SIZE && last ? encodeCursor(last) : null,
      nextReviewOn: agenda.find((item) => item.assetId === asset.id)?.nextReviewOn ?? null,
    };
  }
}
