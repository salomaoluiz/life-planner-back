import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripBudgetInput, GetTripBudgetSchema } from '@travel/application/dto/Trip';
import { isArchived, loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripBudgetRepository, ITripRepository } from '@travel/domain/repository';

export interface TripBudgetResult {
  budget: null | TripBudgetEntity;
  // An archived family reads but never edits (spec 042).
  readOnly: boolean;
  trip: TripEntity;
}

// Spec 146 section 4: whoever reads the trip reads its budget (404 otherwise); `null` when there is none.
export class GetTripBudgetUseCase implements UseCaseWithParams<
  GetTripBudgetInput,
  TripBudgetResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBudgetRepository') private readonly budgets: ITripBudgetRepository,
  ) {}

  async execute(params: GetTripBudgetInput): Promise<TripBudgetResult> {
    const input = validate(GetTripBudgetSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    return {
      budget: await this.budgets.findByTripId(trip.id),
      readOnly: isArchived(input.accessibleOwners, trip),
      trip,
    };
  }
}
