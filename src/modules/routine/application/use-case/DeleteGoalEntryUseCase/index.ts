import { Inject } from '@nestjs/common';

import { DeleteGoalEntryInput, DeleteGoalEntrySchema } from '@routine/application/dto/Goal';
import { goalEntryNotFound, loadWritableGoalTask } from '@routine/application/service/GoalAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineGoalDay } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { IRoutineGoalRepository, IRoutineMarkRepository } from '@routine/domain/repository';
import { GoalDayWindow } from '@routine/domain/service/GoalDayWindow';
import { GoalTransition, GoalTransitionValue } from '@routine/domain/service/GoalTransition';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface DeletedGoalEntry {
  day: RoutineGoalDay;
  dueDate: string;
  mark: null | RoutineTaskMarkEntity;
  removedEntryId: string;
  task: RoutineTaskEntity;
  transition: GoalTransitionValue;
}

// Spec 191 FR 10, 12: removes one entry (by id, or the newest of a day) under the task lock and says what the mark must do.
export class DeleteGoalEntryUseCase implements UseCaseWithParams<
  DeleteGoalEntryInput,
  DeletedGoalEntry
> {
  constructor(
    @Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
  ) {}

  async execute(params: DeleteGoalEntryInput): Promise<DeletedGoalEntry> {
    const input = validate(DeleteGoalEntrySchema, params);

    return withRoutineErrors(async () => {
      const target = await this.target(input);
      const { task } = await loadWritableGoalTask(
        this.marks,
        input.accessibleOwners,
        target.taskId,
      );

      GoalDayWindow.assertDate(task, target.dueDate, input.clock);

      return this.marks.withTaskLock(task.id, async (tx) => {
        const removed =
          'entryId' in input
            ? await this.goals.deleteEntry(input.entryId)
            : await this.goals.deleteLastEntry(task.id, target.dueDate);

        if (!removed) {
          throw goalEntryNotFound();
        }

        const mark = (await tx.find(task.id, target.dueDate)) ?? null;

        return {
          day: removed.day,
          dueDate: target.dueDate,
          mark,
          removedEntryId: removed.entry.id,
          task,
          // A task whose goal was removed keeps its marks as they are.
          transition:
            task.goal === null
              ? 'NONE'
              : GoalTransition.goalTransition({
                  after: removed.day.totalCents,
                  before: removed.day.totalCents + removed.entry.amountCents,
                  goal: removed.day.goalCents,
                  mark,
                }),
        };
      });
    });
  }

  // The task and the date of the request; an entry id that does not exist answers 404 before any access check.
  private async target(input: DeleteGoalEntryInput): Promise<{ dueDate: string; taskId: string }> {
    if (!('entryId' in input)) {
      return { dueDate: input.dueDate, taskId: input.taskId };
    }

    const entry = await this.goals.findEntry(input.entryId);

    if (!entry) {
      throw goalEntryNotFound();
    }

    return { dueDate: entry.dueDate, taskId: entry.taskId };
  }
}
