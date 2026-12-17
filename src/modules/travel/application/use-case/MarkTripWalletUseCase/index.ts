import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { MarkTripWalletInput, MarkTripWalletSchema } from '@travel/application/dto/TripCurrency';
import {
  ensureCurrencyWritable,
  requireTripCurrency,
} from '@travel/application/service/CurrencyAccess';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { MAX_TRIP_WALLETS } from '@travel/domain/enum';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

export interface MarkTripWalletResult {
  created: boolean;
  trip: TripEntity;
  wallet: TripWalletEntity;
}

// Spec 162 FR 2-4: marks an account the API already read as a wallet of the trip (idempotent). The account must be
// active and in the trip currency; at most 10 wallets per trip.
export class MarkTripWalletUseCase implements UseCaseWithParams<
  MarkTripWalletInput,
  MarkTripWalletResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: MarkTripWalletInput): Promise<MarkTripWalletResult> {
    const input = validate(MarkTripWalletSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const currency = requireTripCurrency(trip);

    ensureCurrencyWritable(input.accessibleOwners, trip);

    if (input.account.currency !== currency) {
      throw tripRefusal('WALLET_CURRENCY_MISMATCH', 'The account is not in the trip currency');
    }
    if (input.account.archived) {
      throw tripRefusal('WALLET_ACCOUNT_ARCHIVED', 'An archived account cannot be a wallet');
    }
    if ((await this.currency.countWallets(trip.id)) >= MAX_TRIP_WALLETS) {
      const stored = await this.currency.findWallets(trip.id);

      if (!stored.some((wallet) => wallet.accountId === input.account.id)) {
        throw tripRefusal('WALLET_LIMIT', 'A trip has at most 10 wallets');
      }
    }

    const { created, wallet } = await this.currency.markWallet(
      trip.id,
      input.account.id,
      input.userId,
    );

    return { created, trip, wallet };
  }
}
