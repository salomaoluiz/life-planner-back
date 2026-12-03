import { Inject } from '@nestjs/common';

import {
  GetReviewsSummaryInput,
  GetReviewsSummarySchema,
} from '@investment/application/dto/Review';
import { narrowOwners } from '@investment/domain/entity/OwnerAccess';
import { IReviewRepository } from '@investment/domain/repository';
import {
  countAgenda,
  pickFeatured,
  ReviewAgendaItem,
  ReviewCounts,
} from '@investment/domain/service/ReviewDue';
import { dateToDay } from '@investment/domain/service/ReviewSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface ReviewsSummary {
  counts: ReviewCounts;
  dueAssetIds: string[];
  enabled: boolean;
  longestAgo: { assetId: string; days: number; name: string; ticker: null | string } | null;
}

// Spec 141 FR 22-23, 25: the counts of the selected owners (the overview card) and the assets due today or overdue
// (the chip of the asset list). Owners with reviews off add nothing; "All" skips archived families.
export class GetReviewsSummaryUseCase implements UseCaseWithParams<
  GetReviewsSummaryInput,
  ReviewsSummary
> {
  constructor(@Inject('IReviewRepository') private readonly reviews: IReviewRepository) {}

  async execute(params: GetReviewsSummaryInput): Promise<ReviewsSummary> {
    const input = validate(GetReviewsSummarySchema, params);
    const owners = narrowOwners(input.accessibleOwners, input.ownerId);
    const settings = await this.reviews.findSettingsByOwners(owners);
    const enabled = owners.filter((owner) => settings.get(owner.ownerId)?.enabled);
    const agenda = await this.reviews.findAgenda(enabled);
    const items: ReviewAgendaItem[] = agenda.flatMap((asset) =>
      asset.nextReviewOn ? [{ ...asset, nextReviewOn: asset.nextReviewOn }] : [],
    );
    const oldest = pickFeatured(items);
    const since = oldest ? (oldest.lastReviewedOn ?? oldest.enteredAgendaOn) : null;

    return {
      counts: countAgenda(items, input.today),
      dueAssetIds: items
        .filter((item) => item.nextReviewOn <= input.today)
        .map((item) => item.assetId),
      enabled: enabled.length > 0,
      longestAgo:
        oldest && since
          ? {
              assetId: oldest.assetId,
              days: dateToDay(input.today) - dateToDay(since),
              name: oldest.name,
              ticker: oldest.ticker,
            }
          : null,
    };
  }
}
