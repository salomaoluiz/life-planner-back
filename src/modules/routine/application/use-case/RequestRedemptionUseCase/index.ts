import { Inject, NotFoundException } from '@nestjs/common';

import { RequestRedemptionInput, RequestRedemptionSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
  normalizeText,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { assertEnough } from '@routine/domain/service/RedemptionRules';
import { balanceOf } from '@routine/domain/service/RoutinePointsBalance';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface RequestRedemptionResult {
  // What is still available after the reservation.
  available: number;
  item: RoutineRedemptionEntity;
}

// Spec 189 FR 14: a member asks for an active reward for themselves. The availability check and the insert run under the
// family lock, so two requests of 150 and 100 with 220 available cannot both pass.
export class RequestRedemptionUseCase implements UseCaseWithParams<
  RequestRedemptionInput,
  RequestRedemptionResult
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: RequestRedemptionInput): Promise<RequestRedemptionResult> {
    const input = validate(RequestRedemptionSchema, params);

    return withRoutineErrors(async () => {
      const known = await this.points.findReward(input.rewardId);
      const family = { owner: OwnerType.FAMILY, ownerId: known?.familyId ?? '' };

      if (!known || !hasOwnerAccess(input.accessibleOwners, family)) {
        throw new NotFoundException();
      }

      assertFamilyWritable(input.accessibleOwners, known.familyId);

      const note = normalizeText(input.note);

      return this.points.withLock(known.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());

        const reward = await tx.findReward(input.rewardId);

        if (reward === null) {
          throw new NotFoundException();
        }

        if (reward.archivedAt !== null) {
          throw new RoutineError(RoutineErrorCode.REWARD_ARCHIVED, 'The reward is archived');
        }

        const { available } = balanceOf(await tx.availableOf(input.userId));

        assertEnough(available, reward.points);

        const item = await tx.createRedemption({
          familyId: reward.familyId,
          note,
          points: reward.points,
          requestedById: input.userId,
          requestedByName: input.requesterName,
          rewardId: reward.id,
          rewardName: reward.name,
        });

        return { available: available - reward.points, item };
      });
    });
  }
}
