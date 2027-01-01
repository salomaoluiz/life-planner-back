import { Inject, NotFoundException } from '@nestjs/common';

import { SetMarkExpenseRowInput, SetMarkExpenseRowSchema } from '@routine/application/dto/Mark';
import { ensureOwnerWritable } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 188 FR 8, 10: stores (or clears) the finance row a DONE mark created, so undoing the mark deletes only that row.
export class SetTaskMarkExpenseRowUseCase implements UseCaseWithParams<
  SetMarkExpenseRowInput,
  void
> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: SetMarkExpenseRowInput): Promise<void> {
    const input = validate(SetMarkExpenseRowSchema, params);
    const found = await this.marks.findTaskForMark(input.taskId);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, found.routine);
    await this.marks.withTaskLock(found.task.id, async (tx) =>
      tx.setExpenseRow(found.task.id, input.dueDate, input.expenseRowId),
    );
  }
}
