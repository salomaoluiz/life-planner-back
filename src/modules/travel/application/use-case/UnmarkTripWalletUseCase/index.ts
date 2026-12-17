import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UnmarkTripWalletInput,
  UnmarkTripWalletSchema,
} from '@travel/application/dto/TripCurrency';
import { ensureCurrencyWritable } from '@travel/application/service/CurrencyAccess';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

// Spec 162 FR 5: removes only the mark; the account, its rows and transfers stay.
export class UnmarkTripWalletUseCase implements UseCaseWithParams<
  UnmarkTripWalletInput,
  { trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: UnmarkTripWalletInput): Promise<{ trip: TripEntity }> {
    const input = validate(UnmarkTripWalletSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    ensureCurrencyWritable(input.accessibleOwners, trip);

    if (!(await this.currency.unmarkWallet(trip.id, input.accountId))) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account is not a wallet of this trip');
    }

    return { trip };
  }
}
