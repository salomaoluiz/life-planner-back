import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UnmarkTripWalletInput,
  UnmarkTripWalletSchema,
} from '@travel/application/dto/TripCurrency';
import {
  ensureCurrencyWritable,
  requireTripCurrency,
} from '@travel/application/service/CurrencyAccess';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

// Spec 162 section 4, FR 8, 21: the trip is readable, has a currency and is writable, and the account is one of its
// wallets (422 WALLET_NOT_FOUND). Used before an exchange back and a cash count.
export class AssertTripWalletWritableUseCase implements UseCaseWithParams<
  UnmarkTripWalletInput,
  { currency: string; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: UnmarkTripWalletInput): Promise<{ currency: string; trip: TripEntity }> {
    const input = validate(UnmarkTripWalletSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const currency = requireTripCurrency(trip);

    ensureCurrencyWritable(input.accessibleOwners, trip);

    const wallets = await this.currency.findWallets(trip.id);

    if (!wallets.some((wallet) => wallet.accountId === input.accountId)) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account is not a wallet of this trip');
    }

    return { currency, trip };
  }
}
