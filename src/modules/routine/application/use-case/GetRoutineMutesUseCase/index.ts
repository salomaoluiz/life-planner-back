import { Inject } from '@nestjs/common';

import { GetMutesInput, GetMutesSchema } from '@routine/application/dto/Notice';
import { IRoutineNoticeRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 180 FR 17: the mutes on a set of routines, ONE read; the keys are `muteKey(routineId, userId)`. No ids is no query.
export class GetRoutineMutesUseCase implements UseCaseWithParams<GetMutesInput, Set<string>> {
  constructor(
    @Inject('IRoutineNoticeRepository') private readonly notices: IRoutineNoticeRepository,
  ) {}

  async execute(params: GetMutesInput): Promise<Set<string>> {
    const input = validate(GetMutesSchema, params);

    if (input.routineIds.length === 0) {
      return new Set();
    }

    return this.notices.findMutes([...new Set(input.routineIds)]);
  }
}
