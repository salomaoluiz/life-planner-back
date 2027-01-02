import { Inject } from '@nestjs/common';

import { FamilyPointsInput, FamilyPointsSchema } from '@routine/application/dto/Points';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 189 section 4: deleting a family purges its rewards, redemptions and points settings.
export class DeleteRoutinePointsByFamilyUseCase implements UseCaseWithParams<
  FamilyPointsInput,
  void
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: FamilyPointsInput): Promise<void> {
    await this.points.deleteByFamily(validate(FamilyPointsSchema, params).familyId);
  }
}
