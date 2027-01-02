import { Inject, NotFoundException } from '@nestjs/common';

import { ArchiveRewardInput, ArchiveRewardSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 12: delete = archive. The reward leaves the list and cannot be requested; its open requests stay answerable.
export class ArchiveRoutineRewardUseCase implements UseCaseWithParams<ArchiveRewardInput, void> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: ArchiveRewardInput): Promise<void> {
    const input = validate(ArchiveRewardSchema, params);

    await withRoutineErrors(async () => {
      const known = await this.points.findReward(input.id);
      const family = { owner: OwnerType.FAMILY, ownerId: known?.familyId ?? '' };

      if (!known || known.archivedAt !== null || !hasOwnerAccess(input.accessibleOwners, family)) {
        throw new NotFoundException();
      }

      assertFamilyWritable(input.accessibleOwners, known.familyId);

      await this.points.withLock(known.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());

        const reward = await tx.findReward(input.id);

        if (reward === null || reward.archivedAt !== null) {
          throw new NotFoundException();
        }

        await tx.archiveReward(reward.id, new Date());
      });
    });
  }
}
