import { Inject } from '@nestjs/common';

import { CountMarksInput, CountMarksSchema } from '@routine/application/dto/Mark';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface MarkCounts {
  routine: number;
  tasks: Map<string, number>;
}

// Spec 174 FR 29: how many marks a delete would take with it (one grouped query per level).
export class CountMarksUseCase implements UseCaseWithParams<CountMarksInput, MarkCounts> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: CountMarksInput): Promise<MarkCounts> {
    const input = validate(CountMarksSchema, params);
    const [routine, tasks] = await Promise.all([
      this.marks.countByRoutine(input.routineId),
      this.marks.countByTasks(input.routineId),
    ]);

    return { routine, tasks };
  }
}
