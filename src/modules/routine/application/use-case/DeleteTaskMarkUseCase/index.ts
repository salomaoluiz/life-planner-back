import { Inject, NotFoundException } from '@nestjs/common';

import { DeleteMarkInput, DeleteMarkSchema } from '@routine/application/dto/Mark';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { ensureOwnerWritable, routineRefusal } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineErrorCode, RoutineMarkStatus, RoutineScheduleMode } from '@routine/domain/enum';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { openDateOf } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 174 FR 17: undo is idempotent and never validates the date or the archive state of the task (a mark whose date
// is no longer due can still be removed); an archived family is still a write and is refused.
// Spec 185: the new open date of a task counting from the last time done (null for the others), for the undo toast.
// Spec 186: `revertGestureId` is the stock gesture the deleted mark had (null when none): the API layer reverts it in the same transaction.
// Spec 188: `expenseRowId` is the finance row the deleted mark had created (null when none): the API layer deletes it in the same
// transaction, or refuses with 409 when it was paid.
export interface DeletedMark {
  deleted: boolean;
  // Spec 191: the status the deleted mark had (null when there was none) and whether the task has a goal (re-applies FR 11 after a SKIPPED).
  deletedStatus: null | RoutineMarkStatus;
  expenseRowId: null | string;
  hadGoal: boolean;
  nextDueDate: null | string;
  revertGestureId: null | string;
}

export class DeleteTaskMarkUseCase implements UseCaseWithParams<DeleteMarkInput, DeletedMark> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: DeleteMarkInput): Promise<DeletedMark> {
    const input = validate(DeleteMarkSchema, params);
    const found = await this.marks.findTaskForMark(input.taskId);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, found.routine);

    const { task } = found;
    const floating = task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE;

    return this.marks.withTaskLock(task.id, async (tx) => {
      const existing = await tx.find(task.id, input.dueDate);

      // Spec 191 FR 13: the auto DONE of a goal day goes away with its entries, not with the mark.
      if (
        task.goal !== null &&
        existing?.status === RoutineMarkStatus.DONE &&
        input.source !== 'GOAL'
      ) {
        throw routineRefusal(
          RoutineErrorCode.GOAL_TASK_USE_ENTRIES,
          'Delete the entries to undo a goal task',
        );
      }

      const revertGestureId = existing?.stockGestureId ?? null;
      const expenseRowId = existing?.expenseRowId ?? null;
      const deleted = await tx.delete(task.id, input.dueDate);

      if (!floating) {
        return {
          deleted,
          deletedStatus: existing?.status ?? null,
          expenseRowId,
          hadGoal: task.goal !== null,
          nextDueDate: null,
          revertGestureId,
        };
      }

      // Nothing is stored: deleting the latest mark brings the anchor back, so the open date is re-read from the new latest one.
      const latest = (await tx.latest(task.id)) ?? null;

      return {
        deleted,
        deletedStatus: existing?.status ?? null,
        expenseRowId,
        hadGoal: task.goal !== null,
        nextDueDate: openDateOf(attachFloating([task], latest ? [latest] : [])[0]),
        revertGestureId,
      };
    });
  }
}
