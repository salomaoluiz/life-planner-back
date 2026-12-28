import { Inject } from '@nestjs/common';

import { DeleteRoutineInput, DeleteRoutineSchema } from '@routine/application/dto/Routine';
import {
  ensureOwnerWritable,
  loadReadableRoutine,
} from '@routine/application/service/RoutineAccess';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 17: tasks and assignee rows cascade; the count of tasks that went is for diagnostics only.
export class DeleteRoutineUseCase implements UseCaseWithParams<DeleteRoutineInput, number> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: DeleteRoutineInput): Promise<number> {
    const input = validate(DeleteRoutineSchema, params);
    const routine = await loadReadableRoutine(this.routines, input.accessibleOwners, input.id);

    ensureOwnerWritable(input.accessibleOwners, routine);

    return this.routines.deleteRoutine(routine.id);
  }
}
