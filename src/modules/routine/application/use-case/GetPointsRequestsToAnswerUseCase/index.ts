import { Inject } from '@nestjs/common';

import { PointsContextInput, PointsContextSchema } from '@routine/application/dto/Points';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { isReached, monthOf } from '@routine/domain/service/RoutinePointsGoal';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface PointsContext {
  // Families with points on that the user reads, with their goal of the month.
  families: {
    familyId: string;
    goal?: { earned: number; points: number; reached: boolean; reward: string };
  }[];
  // Open requests of other members of those families (the badge of the Points item and of the Home card).
  requestsToAnswer: number;
}

// Spec 189 FR 9, 22, 24: ONE statement gives the reads of the day, week, overdue and Home what they need: which families have
// points on, their goal and the requests the viewer can answer. Nothing is read without a family.
export class GetPointsRequestsToAnswerUseCase implements UseCaseWithParams<
  PointsContextInput,
  PointsContext
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: PointsContextInput): Promise<PointsContext> {
    const input = validate(PointsContextSchema, params);
    const familyIds = input.accessibleOwners
      .filter(
        (access) =>
          access.owner === OwnerType.FAMILY && hasOwnerAccess(input.accessibleOwners, access),
      )
      .map((access) => access.ownerId);

    if (familyIds.length === 0) {
      return { families: [], requestsToAnswer: 0 };
    }

    const month = monthOf(input.today);
    const rows = await this.points.readHomePoints({ familyIds, month, userId: input.userId });

    return {
      families: rows.map((row) => ({
        familyId: row.familyId,
        ...(row.goalPoints !== null && row.goalReward !== null
          ? {
              goal: {
                earned: row.earned,
                points: row.goalPoints,
                reached: isReached({
                  earned: row.earned,
                  goalPoints: row.goalPoints,
                  month,
                  reachedMonth: row.goalReachedMonth,
                }),
                reward: row.goalReward,
              },
            }
          : {}),
      })),
      requestsToAnswer: rows.reduce((sum, row) => sum + row.toAnswer, 0),
    };
  }
}
