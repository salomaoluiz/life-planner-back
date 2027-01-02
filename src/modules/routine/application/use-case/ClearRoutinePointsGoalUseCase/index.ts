import { Inject } from '@nestjs/common';

import { ClearPointsGoalInput, ClearPointsGoalSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 18: any member removes the goal (the month already reached stays stored, so a new goal never pushes twice).
export class ClearRoutinePointsGoalUseCase implements UseCaseWithParams<
  ClearPointsGoalInput,
  void
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: ClearPointsGoalInput): Promise<void> {
    const input = validate(ClearPointsGoalSchema, params);

    await withRoutineErrors(async () => {
      assertFamilyWritable(input.accessibleOwners, input.familyId);

      await this.points.withLock(input.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());
        await tx.clearGoal(input.userId, input.now ?? new Date());
      });
    });
  }
}
