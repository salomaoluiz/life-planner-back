import { Inject } from '@nestjs/common';

import { GetGoalSeriesInput, GetGoalSeriesSchema } from '@routine/application/dto/Goal';
import { RoutineGoalDay } from '@routine/domain/entity/RoutineGoalEntity';
import { IRoutineGoalRepository } from '@routine/domain/repository';
import { GoalHistory, GoalSeriesDay } from '@routine/domain/service/GoalHistory';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface GoalHistoryRead {
  // Every stored goal day in [from, to] (the days of the month shown come from here too).
  stored: RoutineGoalDay[];
  // The 30 day series; null for a task that never had a goal (no current goal and no stored day).
  series: GoalSeries | null;
}
export interface GoalSeries {
  average?: number;
  currentGoal: number;
  days: GoalSeriesDay[];
}

// Spec 191 FR 20: ONE read of the goal days of a task (access was checked by the history read that calls this).
export class GetGoalSeriesUseCase implements UseCaseWithParams<
  GetGoalSeriesInput,
  GoalHistoryRead
> {
  constructor(@Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository) {}

  async execute(params: GetGoalSeriesInput): Promise<GoalHistoryRead> {
    const input = validate(GetGoalSeriesSchema, params);
    const stored = await this.goals.findSeries(input.taskId, input.from, input.to);

    if (input.currentGoalCents === null && stored.length === 0) {
      return { series: null, stored };
    }

    const currentGoal = (input.currentGoalCents ?? stored[stored.length - 1].goalCents) / 100;
    const series = GoalHistory.series({
      countFrom: input.countFrom,
      currentGoal,
      days: stored.map((day) => ({
        date: day.dueDate,
        goal: day.goalCents / 100,
        total: day.totalCents / 100,
      })),
      dueDates: input.dueDates,
      skipped: new Set(input.skippedDates),
      today: input.today,
    });

    return { series: { ...series, currentGoal }, stored };
  }
}
