import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  GetTripSavingsGoalInput,
  GetTripSavingsGoalSchema,
} from '@travel/application/dto/SavingsGoal';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripSavingsGoalEntity } from '@travel/domain/entity/TripSavingsGoalEntity';
import { TripStatus } from '@travel/domain/enum';
import { ITripRepository, ITripSavingsGoalRepository } from '@travel/domain/repository';

export interface TripSavingsGoalResult {
  goal: null | TripSavingsGoalEntity;
  // An archived family, a CANCELLED or a DONE trip reads but never edits the goal fields (FR 13, section 4).
  readOnly: boolean;
  trip: TripEntity;
}

// Spec 161 section 4: whoever reads the trip reads its goal (404 otherwise); `null` when there is none.
export class GetTripSavingsGoalUseCase implements UseCaseWithParams<
  GetTripSavingsGoalInput,
  TripSavingsGoalResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
  ) {}

  async execute(params: GetTripSavingsGoalInput): Promise<TripSavingsGoalResult> {
    const input = validate(GetTripSavingsGoalSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    return {
      goal: await this.goals.findByTripId(trip.id),
      readOnly:
        isArchived(input.accessibleOwners, trip) ||
        trip.status === TripStatus.CANCELLED ||
        trip.status === TripStatus.DONE,
      trip,
    };
  }
}
