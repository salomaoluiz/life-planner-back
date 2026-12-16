import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { TripSavingsGoalEntity } from '@travel/domain/entity/TripSavingsGoalEntity';
import { ITripSavingsGoalRepository } from '@travel/domain/repository';

// Spec 161 FR 22: the goals of the (at most two) BEFORE trips of the Home in ONE read. The trips were already
// authorized by the Home query.
export class FindTripSavingsGoalsUseCase implements UseCaseWithParams<
  { tripIds: string[] },
  Map<string, TripSavingsGoalEntity>
> {
  constructor(
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
  ) {}

  async execute(params: { tripIds: string[] }): Promise<Map<string, TripSavingsGoalEntity>> {
    const found = await this.goals.findByTripIds(params.tripIds);

    return new Map(found.map((goal) => [goal.tripId, goal]));
  }
}
