import { Inject } from '@nestjs/common';

import { SetPointsGoalInput, SetPointsGoalSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { ROUTINE_POINTS_GOAL_LIMITS } from '@routine/domain/enum';
import { GoalReached, IRoutinePointsRepository } from '@routine/domain/repository';
import { crossed, monthOf } from '@routine/domain/service/RoutinePointsGoal';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface SetGoalResult {
  // Set when the new goal is already met this month: the month is stored as reached and the API pushes once.
  goalReached?: GoalReached;
  settings: RoutinePointsSettingsEntity;
}

// Spec 189 FR 18-19: any member sets or replaces the monthly goal (points 1-1,000,000, reward 1-80). A goal lowered below what the
// month already earned marks the month reached at this write.
export class SetRoutinePointsGoalUseCase implements UseCaseWithParams<
  SetPointsGoalInput,
  SetGoalResult
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: SetPointsGoalInput): Promise<SetGoalResult> {
    const input = validate(SetPointsGoalSchema, params);
    const reward = input.reward.trim();

    if (
      input.points < ROUTINE_POINTS_GOAL_LIMITS.pointsMin ||
      input.points > ROUTINE_POINTS_GOAL_LIMITS.pointsMax ||
      reward.length < 1 ||
      reward.length > ROUTINE_POINTS_GOAL_LIMITS.rewardLength
    ) {
      throw new Error('The goal is 1-1000000 points with a 1-80 character reward');
    }

    return withRoutineErrors(async () => {
      assertFamilyWritable(input.accessibleOwners, input.familyId);

      const month = monthOf(input.today);

      return this.points.withLock(input.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());

        const settings = await tx.setGoal(
          { points: input.points, reward },
          input.userId,
          input.now ?? new Date(),
        );
        const earned = await tx.monthEarned(month);

        if (
          !crossed({
            after: earned,
            before: earned,
            goalPoints: input.points,
            month,
            reachedMonth: settings.goalReachedMonth,
          }) ||
          !(await tx.markGoalReached(month))
        ) {
          return { settings };
        }

        return {
          goalReached: {
            earned,
            familyId: input.familyId,
            goalPoints: input.points,
            month,
            reward,
          },
          settings: { ...settings, goalReachedMonth: month },
        };
      });
    });
  }
}
