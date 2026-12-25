import { Inject } from '@nestjs/common';

import { DeleteTaskInput, DeleteTaskSchema } from '@routine/application/dto/Routine';
import { ensureOwnerWritable, loadReadableTask } from '@routine/application/service/RoutineAccess';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 18: the assignee rows cascade. Spec 186: the stock links cascade too and the movements keep their data (the foreign keys are
// SET NULL); `taskIds` lists the deleted task when it had links, for the API layer to clear its scheduled demand.
export class DeleteRoutineTaskUseCase implements UseCaseWithParams<
  DeleteTaskInput,
  { taskIds: string[] }
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: DeleteTaskInput): Promise<{ taskIds: string[] }> {
    const input = validate(DeleteTaskSchema, params);
    const { routine, task } = await loadReadableTask(
      this.routines,
      input.accessibleOwners,
      input.taskId,
    );

    ensureOwnerWritable(input.accessibleOwners, routine);
    await this.routines.deleteTask(task.id);

    return { taskIds: task.stockLinks.length > 0 ? [task.id] : [] };
  }
}
