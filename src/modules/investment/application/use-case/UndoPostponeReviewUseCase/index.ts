import { ConflictException, Inject, NotFoundException } from '@nestjs/common';

import { PostponeReviewInput, PostponeReviewSchema } from '@investment/application/dto/Review';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { POSTPONE_UNDO_MS } from '@investment/application/use-case/PostponeReviewUseCase';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { IInvestmentRepository, IReviewRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const UNDO_EXPIRED_MESSAGE = 'Não dá mais para desfazer';

// Spec 141 FR 10: restores the date before the postpone within 10 minutes; 409 afterwards or when nothing is postponed.
export class UndoPostponeReviewUseCase implements UseCaseWithParams<
  PostponeReviewInput,
  { nextReviewOn: string }
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IReviewRepository') private readonly reviews: IReviewRepository,
  ) {}

  async execute(params: PostponeReviewInput): Promise<{ nextReviewOn: string }> {
    const input = validate(PostponeReviewSchema, params);
    const asset = await this.investment.findAssetById(input.id);

    if (!asset || !hasOwnerAccess(input.accessibleOwners, asset)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, asset);

    const now = input.now ?? new Date();

    return this.reviews.withLock({ owner: asset.owner, ownerId: asset.ownerId }, async (unit) => {
      const mine = (await unit.agenda()).find((item) => item.assetId === asset.id);

      if (
        !mine?.postponedFromOn ||
        !mine.postponedAt ||
        now.getTime() - mine.postponedAt.getTime() > POSTPONE_UNDO_MS
      ) {
        throw new ConflictException(UNDO_EXPIRED_MESSAGE);
      }

      await unit.setDates([
        {
          assetId: asset.id,
          nextReviewOn: mine.postponedFromOn,
          postponedAt: null,
          postponedFromOn: null,
        },
      ]);

      return { nextReviewOn: mine.postponedFromOn };
    });
  }
}
