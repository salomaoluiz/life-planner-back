import { Inject } from '@nestjs/common';

import { FindDueReviewsInput, FindDueReviewsSchema } from '@investment/application/dto/Review';
import { DueReview } from '@investment/domain/entity/ReviewEntity';
import { IReviewRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 141 FR 20: the assets due today or overdue of every owner with reviews on, for the daily summary (two queries
// whatever the number of owners). The caller already left the archived families out.
export class FindDueReviewsForOwnersUseCase implements UseCaseWithParams<
  FindDueReviewsInput,
  DueReview[]
> {
  constructor(@Inject('IReviewRepository') private readonly reviews: IReviewRepository) {}

  async execute(params: FindDueReviewsInput): Promise<DueReview[]> {
    const input = validate(FindDueReviewsSchema, params);
    const settings = await this.reviews.findSettingsByOwners(input.accessibleOwners);
    const enabled = input.accessibleOwners.filter((owner) => settings.get(owner.ownerId)?.enabled);

    return this.reviews.findDue(enabled, input.localDate);
  }
}
