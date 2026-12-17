import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';
import { loadReadableTrip, toTripView, tripRefusal } from '@travel/application/service/TripAccess';
import { TripCurrencyPlanEntity, TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { TripView } from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';
import {
  ITripClosingRepository,
  ITripCurrencyRepository,
  ITripRepository,
} from '@travel/domain/repository';

const Schema = z.object({
  accessibleOwners: z.array(
    z.object({
      archived: z.boolean().optional(),
      owner: z.enum(OwnerType),
      ownerId: z.string().min(1),
    }),
  ),
  id: z.string().min(1),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  userId: z.string().min(1),
});

export type GetTripClosingBaseInput = z.input<typeof Schema>;
export interface TripClosingBase {
  iofBp: number;
  // An archived family and a cancelled trip read but never write.
  readOnly: boolean;
  trip: TripView;
  wallets: TripWalletEntity[];
}
export type { TripCurrencyPlanEntity };

// Spec 163 FR 1, section 4: whoever reads the trip reads the closing (404 otherwise); 422 TRIP_CLOSING_NOT_AVAILABLE
// before the last day, for CANCELLED and for IDEA.
export class GetTripClosingBaseUseCase implements UseCaseWithParams<
  GetTripClosingBaseInput,
  TripClosingBase
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
    @Inject('ITripClosingRepository') private readonly closing: ITripClosingRepository,
  ) {}

  async execute(params: GetTripClosingBaseInput): Promise<TripClosingBase> {
    const input = validate(Schema, params);
    const trip = toTripView(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
      input.accessibleOwners,
      input.today,
    );

    if (!trip.closingAvailable) {
      throw tripRefusal(
        'TRIP_CLOSING_NOT_AVAILABLE',
        'The closing opens on the last day of the trip',
      );
    }

    const [wallets, iofBp] = await Promise.all([
      this.currency.findWallets(trip.id),
      this.closing.getIofBp(input.userId),
    ]);

    return {
      iofBp,
      readOnly: trip.readOnly || trip.status === TripStatus.CANCELLED,
      trip,
      wallets,
    };
  }
}
