import { Inject, NotFoundException } from '@nestjs/common';

import { TaskExpenseContextInput, TaskExpenseContextSchema } from '@routine/application/dto/Mark';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineScheduleMode } from '@routine/domain/enum';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { addDays } from '@routine/domain/service/LocalDay';
import { markWindow } from '@routine/domain/service/MarkRules';
import { isMissed } from '@routine/domain/service/MissedRule';
import {
  dueDatesBetween,
  firstDueOnOrAfter,
  openDateOf,
} from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// What the expense plan of a task needs to know about it (spec 188 FR 8, 11).
export interface TaskExpenseContext {
  // The first due date of the task: the anchor of a calendar task's series.
  anchorDate: string;
  mode: 'CALENDAR' | 'FROM_LAST_DONE';
  // The open date: the occurrence a DONE mark confirms and the series stands on (null when the task has none).
  openDate: null | string;
  routine: RoutineEntity;
  task: RoutineTaskEntity;
}

// Spec 188 FR 8: the open date. `FROM_LAST_DONE`: the 185 open date. `CALENDAR`: the earliest due date still markable (inside the
// mark window, unmarked and not missed, spec 179, the one the Today and Overdue lists show first), else the next due date after today.
// Runs under the task lock (`SELECT ... FOR UPDATE`, re-entrant in the caller's transaction) so a mark and the re-sync never interleave.
export class GetTaskExpenseContextUseCase implements UseCaseWithParams<
  TaskExpenseContextInput,
  TaskExpenseContext
> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: TaskExpenseContextInput): Promise<TaskExpenseContext> {
    const input = validate(TaskExpenseContextSchema, params);
    const found = await this.marks.findTaskForMark(input.taskId);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
      throw new NotFoundException();
    }

    const { routine, task } = found;
    const floating = task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE;
    const today = input.clock.today;
    const openDate = await this.marks.withTaskLock(task.id, async (tx) => {
      if (floating) {
        const latest = (await tx.latest(task.id)) ?? null;

        return openDateOf(attachFloating([task], latest ? [latest] : [])[0]);
      }

      const window = markWindow(today);
      const due = dueDatesBetween(task, window.from, today);
      const marked = new Set((await tx.findMany(task.id, due)).map((mark) => mark.dueDate));
      const markable = due.find(
        (dueDate) =>
          !marked.has(dueDate) && !isMissed({ clock: { today }, dueDate, mark: null, task }),
      );

      return markable ?? firstDueOnOrAfter(task, addDays(today, 1));
    });

    return {
      anchorDate: floating
        ? task.startDate
        : (firstDueOnOrAfter(task, task.startDate) ?? task.startDate),
      mode: floating ? 'FROM_LAST_DONE' : 'CALENDAR',
      openDate,
      routine,
      task,
    };
  }
}
