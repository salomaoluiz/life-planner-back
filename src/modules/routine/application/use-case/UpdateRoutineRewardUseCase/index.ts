import { Inject, NotFoundException } from '@nestjs/common';

import { UpdateRewardInput, UpdateRewardSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutinePointsRepository, RewardPatch } from '@routine/domain/repository';
import { assertReward, nameKey, normalizeDescription } from '@routine/domain/service/RewardRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 12: edit name, points or description. Open requests keep their snapshot, so an edit never changes them.
export class UpdateRoutineRewardUseCase implements UseCaseWithParams<
  UpdateRewardInput,
  RoutineRewardEntity
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: UpdateRewardInput): Promise<RoutineRewardEntity> {
    const input = validate(UpdateRewardSchema, params);

    return withRoutineErrors(async () => {
      const known = await this.points.findReward(input.id);
      const family = { owner: OwnerType.FAMILY, ownerId: known?.familyId ?? '' };

      if (!known || known.archivedAt !== null || !hasOwnerAccess(input.accessibleOwners, family)) {
        throw new NotFoundException();
      }

      assertFamilyWritable(input.accessibleOwners, known.familyId);

      return this.points.withLock(known.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());

        const reward = await tx.findReward(input.id);

        if (reward === null || reward.archivedAt !== null) {
          throw new NotFoundException();
        }

        const next = {
          description: input.description === undefined ? reward.description : input.description,
          name: input.name ?? reward.name,
          points: input.points ?? reward.points,
        };

        assertReward(next);

        const patch: RewardPatch = {
          description: normalizeDescription(next.description),
          name: next.name.trim(),
          nameKey: nameKey(next.name),
          points: next.points,
        };
        const taken = await tx.findActiveRewardByKey(patch.nameKey as string);

        if (taken !== null && taken.id !== reward.id) {
          throw new RoutineError(RoutineErrorCode.REWARD_NAME_TAKEN, 'The reward name is taken');
        }

        return tx.updateReward(reward.id, patch);
      });
    });
  }
}
