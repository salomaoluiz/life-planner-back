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

// Spec 161 FR 15: only unlinks; the series keeps existing in Finances.
export class ClearTripSavingsTransferUseCase implements UseCaseWithParams<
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

    ensureGoalWritable(input.accessibleOwners, trip);

    if (!(await this.goals.clearTransfer(trip.id))) {
      throw new NotFoundException();
    }
  }
}
