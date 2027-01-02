import { Inject } from '@nestjs/common';

import { MemberRedemptionsInput, MemberRedemptionsSchema } from '@routine/application/dto/Points';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 189 section 4: a member who leaves or is removed has their REQUESTED redemptions cancelled (MEMBER_LEFT) in the removal
// transaction; their earned points and the confirmed redemptions stay. Returns how many were cancelled.
export class CancelMemberRedemptionsUseCase implements UseCaseWithParams<
  MemberRedemptionsInput,
  number
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: MemberRedemptionsInput): Promise<number> {
    const input = validate(MemberRedemptionsSchema, params);

    return this.points.cancelOpenByMember(input.familyId, input.userId, input.now ?? new Date());
  }
}
