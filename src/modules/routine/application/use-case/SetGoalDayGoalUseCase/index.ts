import { Inject } from '@nestjs/common';

import { SetGoalDayGoalInput, SetGoalDayGoalSchema } from '@routine/application/dto/Goal';
import { RoutineGoalDay } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { IRoutineGoalRepository, IRoutineMarkRepository } from '@routine/domain/repository';
import { GoalTransition, GoalTransitionValue } from '@routine/domain/service/GoalTransition';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface GoalDayRecomputed {
  day: RoutineGoalDay;
  mark: null | RoutineTaskMarkEntity;
  transition: GoalTransitionValue;
}

// Spec 191 FR 5: a goal change applies from the user's today. Today's goal day (when it exists) takes the new amount and the
// transition says what the mark must do (8 of 10 with a DONE mark undoes it, 8 of 8 without one marks it). Other days keep their
// stored goal. Runs in the transaction of the task update, under the task lock.
export class SetGoalDayGoalUseCase implements UseCaseWithParams<
  SetGoalDayGoalInput,
  GoalDayRecomputed | null
> {
  constructor(
    @Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
  ) {}

  async execute(params: SetGoalDayGoalInput): Promise<GoalDayRecomputed | null> {
    const input = validate(SetGoalDayGoalSchema, params);

    return this.marks.withTaskLock(input.taskId, async (tx) => {
      const day = await this.goals.setDayGoal(input.taskId, input.dueDate, input.goalCents);

      if (!day) {
        return null;
      }

      const mark = (await tx.find(input.taskId, input.dueDate)) ?? null;

      return {
        day,
        mark,
        transition: GoalTransition.goalTransition({
          after: day.totalCents,
          before: day.totalCents,
          goal: day.goalCents,
          mark,
        }),
      };
    });
  }
}
