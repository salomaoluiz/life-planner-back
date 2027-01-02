import { Inject } from '@nestjs/common';

import { SetPointsEnabledInput, SetPointsEnabledSchema } from '@routine/application/dto/Points';
import { assertFamilyWritable } from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 1-3: any accepted member turns the family's points on or off. On stores who and when; off keeps every other column.
export class SetRoutinePointsEnabledUseCase implements UseCaseWithParams<
  SetPointsEnabledInput,
  RoutinePointsSettingsEntity
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: SetPointsEnabledInput): Promise<RoutinePointsSettingsEntity> {
    const input = validate(SetPointsEnabledSchema, params);

    return withRoutineErrors(async () => {
      assertFamilyWritable(input.accessibleOwners, input.familyId);

      return this.points.withLock(input.familyId, async (tx) =>
        tx.setEnabled(input.enabled, input.userId, input.now ?? new Date()),
      );
    });
  }
}
