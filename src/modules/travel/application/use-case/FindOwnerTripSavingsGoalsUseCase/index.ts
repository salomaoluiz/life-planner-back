import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripSavingsGoalEntity } from '@travel/domain/entity/TripSavingsGoalEntity';
import { ITripRepository, ITripSavingsGoalRepository } from '@travel/domain/repository';

export interface OwnerTripGoal {
  goal: TripSavingsGoalEntity;
  trip: TripEntity;
}

// Spec 168 FR 22: the savings goals of every readable trip that has not started, in TWO reads (the goals with their
// sources, then the trips). A finished 161 goal (the trip started) never appears, so the finance goals list never
// computes it. Archived families are read too: the list is read only.
export class FindOwnerTripSavingsGoalsUseCase implements UseCaseWithParams<
  { accessibleOwners: OwnerAccess[]; today: string },
  OwnerTripGoal[]
> {
  constructor(
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
    @Inject('ITripRepository') private readonly trips: ITripRepository,
  ) {}

  async execute(params: {
    accessibleOwners: OwnerAccess[];
    today: string;
  }): Promise<OwnerTripGoal[]> {
    if (params.accessibleOwners.length === 0) {
      return [];
    }

    const goals = await this.goals.findByOwners(params.accessibleOwners, params.today);

    if (goals.length === 0) {
      return [];
    }

    const trips = new Map(
      (await this.trips.findByIds(goals.map((goal) => goal.tripId))).map((trip) => [trip.id, trip]),
    );

    return goals.flatMap((goal) => {
      const trip = trips.get(goal.tripId);

      return trip ? [{ goal, trip }] : [];
    });
  }
}
