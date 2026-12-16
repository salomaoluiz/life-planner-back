import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  GetTripSavingsGoalInput,
  GetTripSavingsGoalSchema,
} from '@travel/application/dto/SavingsGoal';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripSavingsMoveImpact } from '@travel/domain/entity/TripSavingsGoalEntity';
import { ITripRepository, ITripSavingsGoalRepository } from '@travel/domain/repository';

// Spec 161 section 4: what moving a personal trip to `familyId` would do to the goal.
export class PreviewTripSavingsMoveUseCase implements UseCaseWithParams<
  { familyId: string } & GetTripSavingsGoalInput,
  TripSavingsMoveImpact
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
  ) {}

  async execute(
    params: { familyId: string } & GetTripSavingsGoalInput,
  ): Promise<TripSavingsMoveImpact> {
    const input = validate(GetTripSavingsGoalSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    return this.goals.previewMove(trip.id, params.familyId);
  }
}
