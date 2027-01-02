import { Inject } from '@nestjs/common';

import { GetPointsInput, GetPointsSchema } from '@routine/application/dto/Points';
import { assertFamilyReadable, isFamilyArchived } from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { canCancel, canConfirm } from '@routine/domain/service/RedemptionRules';
import { balanceOf } from '@routine/domain/service/RoutinePointsBalance';
import {
  closedMonths,
  goalEarned,
  isReached,
  monthOf,
} from '@routine/domain/service/RoutinePointsGoal';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface PointsGoalData {
  earned: number;
  months: { earned: number; month: string }[];
  points: number;
  reached: boolean;
  reward: string;
  updatedById: null | string;
}
export interface PointsMemberData {
  available: number;
  balance: number;
  earnedThisMonth: number;
  reserved: number;
  userId: string;
}
export interface PointsOverviewOutput {
  enabled: boolean;
  enabledAt: Date | null;
  familyId: string;
  // Members in the order given (the API names and orders them).
  goal: null | PointsGoalData;
  members: PointsMemberData[];
  readOnly: boolean;
  requests: ({ canCancel: boolean; canConfirm: boolean } & RoutineRedemptionEntity)[];
  rewards: RoutineRewardEntity[];
  settings: null | RoutinePointsSettingsEntity;
  today: string;
}

// Spec 189 FR 10-11, 13, 18, 20: the balances (ONE marks statement and ONE sums statement for the whole family), the goal of the
// month, the rewards and the open requests. A family with points off gets only the switch state.
export class GetRoutinePointsUseCase implements UseCaseWithParams<
  GetPointsInput,
  PointsOverviewOutput
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: GetPointsInput): Promise<PointsOverviewOutput> {
    const input = validate(GetPointsSchema, params);

    return withRoutineErrors(async () => {
      assertFamilyReadable(input.accessibleOwners, input.familyId);

      const month = monthOf(input.today);
      const months = [month, ...closedMonths(month)];
      const data = await this.points.readOverview({ familyId: input.familyId, month, months });
      const { settings } = data;
      const base = {
        enabled: settings?.enabled ?? false,
        enabledAt: settings?.enabledAt ?? null,
        familyId: input.familyId,
        readOnly: isFamilyArchived(input.accessibleOwners, input.familyId),
        settings,
        today: input.today,
      };

      if (!settings?.enabled) {
        return { ...base, goal: null, members: [], requests: [], rewards: [] };
      }

      const earnedOf = new Map(data.monthTotals.map((row) => [row.month, row.earned]));
      const earned = goalEarned(
        data.monthTotals.map((row) => ({ month: row.month, points: row.earned })),
        month,
      );

      return {
        ...base,
        goal:
          settings.goalPoints !== null && settings.goalReward !== null
            ? {
                earned,
                months: closedMonths(month)
                  .reverse()
                  .map((closed) => ({ earned: earnedOf.get(closed) ?? 0, month: closed })),
                points: settings.goalPoints,
                reached: isReached({
                  earned,
                  goalPoints: settings.goalPoints,
                  month,
                  reachedMonth: settings.goalReachedMonth,
                }),
                reward: settings.goalReward,
                updatedById: settings.goalUpdatedById,
              }
            : null,
        members: input.memberIds.map((userId): PointsMemberData => {
          const totals = data.totals.get(userId);
          const { available, balance, reserved } = balanceOf({
            earned: totals?.earned ?? 0,
            reserved: totals?.reserved ?? 0,
            spent: totals?.spent ?? 0,
          });

          return {
            available,
            balance,
            earnedThisMonth: totals?.earnedThisMonth ?? 0,
            reserved,
            userId,
          };
        }),
        requests: data.requests.map((request) => ({
          ...request,
          canCancel: canCancel(request, input.userId) === 'OK',
          canConfirm:
            canConfirm(request, input.userId) === 'OK' && input.memberIds.includes(input.userId),
        })),
        rewards: data.rewards,
      };
    });
  }
}
