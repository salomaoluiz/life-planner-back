import { Inject } from '@nestjs/common';

import { DeleteTaskInput, DeleteTaskSchema } from '@routine/application/dto/Routine';
import { ensureOwnerWritable, loadReadableTask } from '@routine/application/service/RoutineAccess';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 18: the assignee rows cascade.
export class DeleteRoutineTaskUseCase implements UseCaseWithParams<DeleteTaskInput, void> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: DeleteTaskInput): Promise<void> {
    const input = validate(DeleteTaskSchema, params);
    const { routine, task } = await loadReadableTask(
      this.routines,
      input.accessibleOwners,
      input.taskId,
    );

    ensureOwnerWritable(input.accessibleOwners, routine);
    await this.routines.deleteTask(task.id);
  }
}
