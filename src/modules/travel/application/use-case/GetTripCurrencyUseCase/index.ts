import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripCurrencyInput, GetTripCurrencySchema } from '@travel/application/dto/TripCurrency';
import { requireTripCurrency } from '@travel/application/service/CurrencyAccess';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripCurrencyPlanEntity, TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

export interface TripCurrencyResult {
  // The plan only counts while it is in the trip currency (FR 1).
  plan: null | TripCurrencyPlanEntity;
  // An archived family and a cancelled trip read but never edit.
  readOnly: boolean;
  trip: TripEntity;
  // Every stored mark (the API keeps the ones whose account the caller reads and that match the currency).
  wallets: TripWalletEntity[];
}

// Spec 162 section 4, FR 1: whoever reads the trip reads its marks and plan (404 otherwise); 422 without currency.
export class GetTripCurrencyUseCase implements UseCaseWithParams<
  GetTripCurrencyInput,
  TripCurrencyResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: GetTripCurrencyInput): Promise<TripCurrencyResult> {
    const input = validate(GetTripCurrencySchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const currency = requireTripCurrency(trip);
    const [wallets, plan] = await Promise.all([
      this.currency.findWallets(trip.id),
      this.currency.findPlan(trip.id),
    ]);

    return {
      plan: plan && plan.currency === currency ? plan : null,
      readOnly: isArchived(input.accessibleOwners, trip) || trip.status === TripStatus.CANCELLED,
      trip,
      wallets,
    };
  }
}
