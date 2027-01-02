import { Inject } from '@nestjs/common';

import { CreateRewardInput, CreateRewardSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import {
  assertActiveCount,
  assertReward,
  nameKey,
  normalizeDescription,
} from '@routine/domain/service/RewardRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 12: any member creates a reward (name 1-60 unique among the active ones, points 1-100000, at most 50 active).
export class CreateRoutineRewardUseCase implements UseCaseWithParams<
  CreateRewardInput,
  RoutineRewardEntity
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: CreateRewardInput): Promise<RoutineRewardEntity> {
    const input = validate(CreateRewardSchema, params);

    assertReward(input);

    return withRoutineErrors(async () => {
      assertFamilyWritable(input.accessibleOwners, input.familyId);

      return this.points.withLock(input.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());
        assertActiveCount(await tx.countActiveRewards());

        const key = nameKey(input.name);

        if ((await tx.findActiveRewardByKey(key)) !== null) {
          throw new RoutineError(RoutineErrorCode.REWARD_NAME_TAKEN, 'The reward name is taken');
        }

        return tx.createReward({
          createdById: input.userId,
          description: normalizeDescription(input.description),
          familyId: input.familyId,
          name: input.name.trim(),
          nameKey: key,
          points: input.points,
        });
      });
    });
  }
}
