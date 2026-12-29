import { Inject, NotFoundException } from '@nestjs/common';

import { DeleteMarkInput, DeleteMarkSchema } from '@routine/application/dto/Mark';
import { ensureOwnerWritable } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 174 FR 17: undo is idempotent and never validates the date or the archive state of the task (a mark whose date
// is no longer due can still be removed); an archived family is still a write and is refused.
export class DeleteTaskMarkUseCase implements UseCaseWithParams<DeleteMarkInput, boolean> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: DeleteMarkInput): Promise<boolean> {
    const input = validate(DeleteMarkSchema, params);
    const found = await this.marks.findTaskForMark(input.taskId);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, found.routine);

    return this.marks.withTaskLock(found.task.id, async (tx) =>
      tx.delete(found.task.id, input.dueDate),
    );
  }
}
