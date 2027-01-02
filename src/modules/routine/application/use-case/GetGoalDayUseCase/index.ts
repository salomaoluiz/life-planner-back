import { Inject } from '@nestjs/common';

import { GetGoalDayInput, GetGoalDaySchema } from '@routine/application/dto/Goal';
import { loadGoalTask } from '@routine/application/service/GoalAccess';
import { routineRefusal, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineGoalDay, RoutineGoalEntry } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { IRoutineGoalRepository, IRoutineMarkRepository } from '@routine/domain/repository';
import { GoalDayState, GoalDayStateValue } from '@routine/domain/service/GoalDayState';
import { GoalDayWindow } from '@routine/domain/service/GoalDayWindow';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface GoalDayView {
  allowedDates: string[];
  // Whether a new entry is accepted today (an allowed date of an active task, not skipped).
  canLog: boolean;
  day: RoutineGoalDay;
  entries: RoutineGoalEntry[];
  state: GoalDayStateValue;
  task: RoutineTaskEntity;
}

// Spec 191 FR 17 and API: one day of a goal task with its entries and the dates the modal offers. A date without a goal day
// answers the task's current goal with total 0.
export class GetGoalDayUseCase implements UseCaseWithParams<GetGoalDayInput, GoalDayView> {
  constructor(
    @Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
  ) {}

  async execute(params: GetGoalDayInput): Promise<GoalDayView> {
    const input = validate(GetGoalDaySchema, params);

    return withRoutineErrors(async () => {
      const { routine, task } = await loadGoalTask(
        this.marks,
        input.accessibleOwners,
        input.taskId,
      );
      const [stored, entries, marks] = await Promise.all([
        this.goals.findDay(task.id, input.dueDate),
        this.goals.entriesOf(task.id, input.dueDate),
        this.marks.findTaskMarks({
          from: input.dueDate,
          once: false,
          taskId: task.id,
          to: input.dueDate,
        }),
      ]);

      if (!stored && task.goal === null) {
        throw routineRefusal(RoutineErrorCode.GOAL_NOT_SET, 'The task has no goal');
      }

      const goal = task.goal;
      const day: RoutineGoalDay =
        stored ??
        ({
          dueDate: input.dueDate,
          entryCount: 0,
          goalCents: goal?.amountCents ?? 0,
          lastLoggedAt: null,
          taskId: task.id,
          totalCents: 0,
          unit: goal?.unit ?? 'CUSTOM',
          unitLabel: goal?.unitLabel ?? null,
        } as RoutineGoalDay);
      const mark: null | RoutineTaskMarkEntity =
        marks.find((entry) => entry.dueDate === input.dueDate) ?? null;
      const allowedDates = task.goal ? GoalDayWindow.allowedDates(task, input.clock) : [];
      const writable =
        task.archivedAt === null &&
        routine.archivedAt === null &&
        !input.accessibleOwners.some(
          (access) =>
            access.owner === routine.owner && access.ownerId === routine.ownerId && access.archived,
        );

      return {
        allowedDates,
        canLog: writable && allowedDates.includes(input.dueDate) && mark?.status !== 'SKIPPED',
        day,
        entries,
        state: GoalDayState.goalDayState({
          dueDate: input.dueDate,
          goal: day.goalCents,
          mark,
          today: input.clock.today,
          total: day.totalCents,
        }),
        task,
      };
    });
  }
}
