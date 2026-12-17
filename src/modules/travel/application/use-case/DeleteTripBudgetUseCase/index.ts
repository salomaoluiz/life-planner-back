import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripBudgetInput, GetTripBudgetSchema } from '@travel/application/dto/Trip';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { ITripBudgetRepository, ITripRepository } from '@travel/domain/repository';

// Spec 146 FR 14: removes the budget and its lines; 404 when the trip has none.
export class DeleteTripBudgetUseCase implements UseCaseWithParams<GetTripBudgetInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBudgetRepository') private readonly budgets: ITripBudgetRepository,
  ) {}

  async execute(params: GetTripBudgetInput): Promise<void> {
    const input = validate(GetTripBudgetSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    requirePlanned(trip);
    ensureOwnerWritable(input.accessibleOwners, trip);

    if (!(await this.budgets.delete(trip.id))) {
      throw new NotFoundException();
    }
  }
}
