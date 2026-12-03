import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { PostponeReviewInput, PostponeReviewSchema } from '@investment/application/dto/Review';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import { IInvestmentRepository, IReviewRepository } from '@investment/domain/repository';
import { dailyCapacity, postpone, windowDays } from '@investment/domain/service/ReviewSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const POSTPONE_UNDO_MS = 10 * 60 * 1000;

export interface PostponeReviewResult {
  nextReviewOn: string;
  undoUntil: Date;
}

// Spec 141 FR 10: the next date moves to the first free day on or after `max(today, date) + 7`; no review is created.
// The previous date is kept so that the undo of the next 10 minutes can restore it.
export class PostponeReviewUseCase implements UseCaseWithParams<
  PostponeReviewInput,
  PostponeReviewResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IReviewRepository') private readonly reviews: IReviewRepository,
  ) {}

  async execute(params: PostponeReviewInput): Promise<PostponeReviewResult> {
    const input = validate(PostponeReviewSchema, params);
    const asset = await this.investment.findAssetById(input.id);

    if (!asset || !hasOwnerAccess(input.accessibleOwners, asset)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, asset);

    const owner = { owner: asset.owner, ownerId: asset.ownerId };
    const settings = await this.reviews.findSettings(owner);

    if (!settings?.enabled || asset.status !== InvestmentAssetStatus.ACTIVE) {
      throw new UnprocessableEntityException({
        code: 'REVIEW_NOT_ENABLED',
        message: 'This asset is not in the review agenda',
      });
    }

    const now = input.now ?? new Date();

    return this.reviews.withLock(owner, async (unit) => {
      const agenda = await unit.agenda();
      const mine = agenda.find((item) => item.assetId === asset.id);

      if (!mine?.nextReviewOn) {
        throw new UnprocessableEntityException({
          code: 'REVIEW_NOT_ENABLED',
          message: 'This asset is not in the review agenda',
        });
      }

      const taken = agenda.flatMap((item) =>
        item.assetId !== asset.id && item.nextReviewOn ? [item.nextReviewOn] : [],
      );
      const capacity = dailyCapacity(agenda.length, windowDays(input.today, settings.windowMonths));
      const nextReviewOn = postpone(mine.nextReviewOn, input.today, taken, capacity);

      await unit.setDates([
        {
          assetId: asset.id,
          nextReviewOn,
          postponedAt: now,
          postponedFromOn: mine.nextReviewOn,
        },
      ]);

      return { nextReviewOn, undoUntil: new Date(now.getTime() + POSTPONE_UNDO_MS) };
    });
  }
}
