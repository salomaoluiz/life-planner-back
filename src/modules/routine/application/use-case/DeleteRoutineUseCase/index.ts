import { Inject } from '@nestjs/common';

import { DeleteRoutineInput, DeleteRoutineSchema } from '@routine/application/dto/Routine';
import {
  ensureOwnerWritable,
  loadReadableRoutine,
} from '@routine/application/service/RoutineAccess';
import { ROUTINE_LIMITS } from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 17: tasks and assignee rows cascade; the count of tasks that went is for diagnostics only. Spec 186: the links cascade, the
// movements keep their data, and `taskIds` lists the tasks that had links (their scheduled demand goes, the API layer clears it).
export class DeleteRoutineUseCase implements UseCaseWithParams<
  DeleteRoutineInput,
  { deleted: number; taskIds: string[] }
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: DeleteRoutineInput): Promise<{ deleted: number; taskIds: string[] }> {
    const input = validate(DeleteRoutineSchema, params);
    const routine = await loadReadableRoutine(this.routines, input.accessibleOwners, input.id);

    ensureOwnerWritable(input.accessibleOwners, routine);

    const tasks = await this.routines.findTasksByRoutine(routine.id, ROUTINE_LIMITS.tasks);
    const deleted = await this.routines.deleteRoutine(routine.id);

    return {
      deleted,
      taskIds: tasks.filter((task) => task.stockLinks.length > 0).map((task) => task.id),
    };
  }
}
