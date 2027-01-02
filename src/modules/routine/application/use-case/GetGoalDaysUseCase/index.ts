import { Inject } from '@nestjs/common';

import { GetGoalDaysInput, GetGoalDaysSchema } from '@routine/application/dto/Goal';
import { RoutineGoalDay } from '@routine/domain/entity/RoutineGoalEntity';
import { IRoutineGoalRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 191 FR 16, 18: the stored goal days of the occurrences of a read, in ONE grouped statement (none without pairs). The key of
// the map is `taskId|dueDate`.
export class GetGoalDaysUseCase implements UseCaseWithParams<
  GetGoalDaysInput,
  Map<string, RoutineGoalDay>
> {
  constructor(@Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository) {}

  async execute(params: GetGoalDaysInput): Promise<Map<string, RoutineGoalDay>> {
    const input = validate(GetGoalDaysSchema, params);

    return input.pairs.length === 0 ? new Map() : this.goals.findDays(input.pairs);
  }
}
