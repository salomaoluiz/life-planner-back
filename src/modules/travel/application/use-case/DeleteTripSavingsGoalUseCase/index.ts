import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  GetTripSavingsGoalInput,
  GetTripSavingsGoalSchema,
} from '@travel/application/dto/SavingsGoal';
import { ensureGoalWritable } from '@travel/application/service/SavingsGoalAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { ITripRepository, ITripSavingsGoalRepository } from '@travel/domain/repository';

// Spec 161 FR 24: deletes the goal and its sources only; 404 when the trip has none. Allowed on a DONE trip.
export class DeleteTripSavingsGoalUseCase implements UseCaseWithParams<
  GetTripSavingsGoalInput,
  void
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
  ) {}

  async execute(params: GetTripSavingsGoalInput): Promise<void> {
    const input = validate(GetTripSavingsGoalSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    ensureGoalWritable(input.accessibleOwners, trip, true);

    if (!(await this.goals.delete(trip.id))) {
      throw new NotFoundException();
    }
  }
}
