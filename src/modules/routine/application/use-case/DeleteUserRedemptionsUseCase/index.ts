import { Inject } from '@nestjs/common';

import { UserPointsInput, UserPointsSchema } from '@routine/application/dto/Points';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 189 section 4: account deletion drops the user's open requests first, so the `SET NULL` foreign keys only leave closed
// redemptions (which keep their name snapshots). Returns how many were dropped.
export class DeleteUserRedemptionsUseCase implements UseCaseWithParams<UserPointsInput, number> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: UserPointsInput): Promise<number> {
    return this.points.deleteOpenByUser(validate(UserPointsSchema, params).userId);
  }
}
