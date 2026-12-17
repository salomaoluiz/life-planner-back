import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';
import {
  ensureCurrencyWritable,
  requireTripCurrency,
} from '@travel/application/service/CurrencyAccess';
import { loadReadableTrip, tripRefusal } from '@travel/application/service/TripAccess';
import { TripStatus } from '@travel/domain/enum';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

const Schema = z.object({
  accessibleOwners: z.array(
    z.object({
      archived: z.boolean().optional(),
      owner: z.enum(OwnerType),
      ownerId: z.string().min(1),
    }),
  ),
  accountId: z.string().min(1),
  id: z.string().min(1),
  kept: z.boolean(),
  userId: z.string().min(1),
});

export type SetTripWalletLeftoverKeptInput = z.input<typeof Schema>;

// Spec 163 FR 17: "Keep for the next trip" stores `leftover_kept_at` (the leftover leaves the pending list); undo
// clears it. Whoever edits the trip; 422 WALLET_NOT_FOUND when the account is not one of its wallets.
export class SetTripWalletLeftoverKeptUseCase implements UseCaseWithParams<
  SetTripWalletLeftoverKeptInput,
  void
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: SetTripWalletLeftoverKeptInput): Promise<void> {
    const input = validate(Schema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    if (trip.status === TripStatus.IDEA) {
      throw tripRefusal(
        'TRIP_CLOSING_NOT_AVAILABLE',
        'The closing opens on the last day of the trip',
      );
    }
    requireTripCurrency(trip);
    ensureCurrencyWritable(input.accessibleOwners, trip);

    const wallet = await this.currency.setLeftoverKept(
      trip.id,
      input.accountId,
      input.kept ? input.userId : null,
    );

    if (!wallet) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account is not a wallet of this trip');
    }
  }
}
