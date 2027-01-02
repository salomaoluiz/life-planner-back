import { Inject } from '@nestjs/common';

import { AddGoalEntryInput, AddGoalEntrySchema } from '@routine/application/dto/Goal';
import { loadWritableGoalTask } from '@routine/application/service/GoalAccess';
import { routineRefusal, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineGoalDay, RoutineGoalEntry } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineErrorCode, RoutineMarkStatus } from '@routine/domain/enum';
import { IRoutineGoalRepository, IRoutineMarkRepository } from '@routine/domain/repository';
import { GoalDayWindow } from '@routine/domain/service/GoalDayWindow';
import { GoalRules } from '@routine/domain/service/GoalRules';
import { GoalTransition, GoalTransitionValue } from '@routine/domain/service/GoalTransition';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface AddedGoalEntry {
  day: RoutineGoalDay;
  entry: RoutineGoalEntry;
  // The mark of the day BEFORE this entry (the API layer applies the transition on top of it).
  mark: null | RoutineTaskMarkEntity;
  replayed: boolean;
  task: RoutineTaskEntity;
  transition: GoalTransitionValue;
}

// Spec 191 FR 7-10: one entry of a goal day, written under the task lock. It does NOT write the mark: the API layer applies
// `transition` through the mark path in the same transaction.
export class AddGoalEntryUseCase implements UseCaseWithParams<AddGoalEntryInput, AddedGoalEntry> {
  constructor(
    @Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
  ) {}

  async execute(params: AddGoalEntryInput): Promise<AddedGoalEntry> {
    const input = validate(AddGoalEntrySchema, params);

    return withRoutineErrors(async () => {
      const { task } = await loadWritableGoalTask(this.marks, input.accessibleOwners, input.taskId);

      if (task.goal === null) {
        throw routineRefusal(RoutineErrorCode.GOAL_NOT_SET, 'The task has no goal');
      }

      const goal = task.goal;

      GoalDayWindow.assertDate(task, input.dueDate, input.clock);

      return this.marks.withTaskLock(task.id, async (tx) => {
        const mark = (await tx.find(task.id, input.dueDate)) ?? null;

        // A repeated `clientId` (double tap, retry) gives back the stored entry and changes nothing.
        const replay = input.clientId
          ? await this.goals.findEntryByClientId(task.id, input.clientId)
          : null;

        if (replay) {
          const stored = await this.goals.findDay(task.id, replay.dueDate);

          if (stored) {
            return { day: stored, entry: replay, mark, replayed: true, task, transition: 'NONE' };
          }
        }

        if (mark?.status === RoutineMarkStatus.SKIPPED) {
          throw routineRefusal(RoutineErrorCode.OCCURRENCE_SKIPPED, 'The day was skipped');
        }

        const amountCents = GoalRules.assertEntryAmount(input.amount, goal.unit);
        const day = await this.goals.findDay(task.id, input.dueDate);

        GoalRules.assertEntryCount(day?.entryCount ?? 0);
        GoalRules.assertTotal(day?.totalCents ?? 0, amountCents);

        const written = await this.goals.insertEntry({
          amountCents,
          clientId: input.clientId ?? null,
          dueDate: input.dueDate,
          goal: { amountCents: goal.amountCents, unit: goal.unit, unitLabel: goal.unitLabel },
          loggedById: input.userId,
          taskId: task.id,
        });

        return {
          day: written.day,
          entry: written.entry,
          mark,
          replayed: false,
          task,
          transition: GoalTransition.goalTransition({
            after: written.day.totalCents,
            before: day?.totalCents ?? 0,
            goal: written.day.goalCents,
            mark,
          }),
        };
      });
    });
  }
}
