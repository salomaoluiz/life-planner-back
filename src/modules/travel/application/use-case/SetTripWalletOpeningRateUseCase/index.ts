import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SetTripWalletOpeningRateInput,
  SetTripWalletOpeningRateSchema,
} from '@travel/application/dto/TripCurrency';
import { ensureCurrencyWritable } from '@travel/application/service/CurrencyAccess';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

// Spec 162 FR 9: sets (or clears with null) the opening rate of a wallet.
export class SetTripWalletOpeningRateUseCase implements UseCaseWithParams<
  SetTripWalletOpeningRateInput,
  { trip: TripEntity; wallet: TripWalletEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(
    params: SetTripWalletOpeningRateInput,
  ): Promise<{ trip: TripEntity; wallet: TripWalletEntity }> {
    const input = validate(SetTripWalletOpeningRateSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    ensureCurrencyWritable(input.accessibleOwners, trip);

    const wallet = await this.currency.setOpeningRate(trip.id, input.accountId, input.openingRate);

    if (!wallet) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account is not a wallet of this trip');
    }

    return { trip, wallet };
  }
}
