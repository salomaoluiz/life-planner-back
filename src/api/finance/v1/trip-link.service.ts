import { BadRequestException, Injectable } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApplyDefaultTripShareUseCase } from '@travel/application/use-case/ApplyDefaultTripShareUseCase';
import { AssertBookingLinkableUseCase } from '@travel/application/use-case/AssertBookingLinkableUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { TripShareTargetKind } from '@travel/domain/enum';

export interface TripLinkRef {
  // Spec 151: the booking of the trip the row pays.
  bookingId?: string;
  // Spec 145: destination currency (null on a national trip), for the local-currency checks.
  currency: null | string;
  id: string;
  owner: OwnerType;
  ownerId: string;
}

// Spec 144 rule 8: the finance create routes accept an optional `tripId`. Travel says whether the caller reads (and may
// write) that trip (`404 TRIP_NOT_FOUND`, `422` archived family); the finance use case then checks the owner rules.
@Injectable()
export class TripLinkService {
  constructor(
    private readonly assertTripLinkableUseCase: AssertTripLinkableUseCase,
    private readonly assertBookingLinkableUseCase: AssertBookingLinkableUseCase,
    private readonly applyDefaultTripShareUseCase: ApplyDefaultTripShareUseCase,
  ) {}

  // Spec 159 FR 5: a target that was just linked to a trip gets the default share while the split is on.
  async applyDefaultShare(
    tripId: string | undefined,
    target: { id: string; kind: TripShareTargetKind },
  ): Promise<void> {
    if (tripId) {
      await this.applyDefaultTripShareUseCase.execute({ targets: [target], tripId });
    }
  }

  async resolve(
    accessibleOwners: OwnerAccess[],
    tripId: string | undefined,
    bookingId?: string,
  ): Promise<{ trip?: TripLinkRef }> {
    if (!tripId) {
      if (bookingId) {
        throw new BadRequestException('A booking needs the trip it belongs to');
      }

      return {};
    }

    const trip = await this.assertTripLinkableUseCase.execute({
      accessibleOwners,
      id: tripId,
      write: true,
    });

    if (bookingId) {
      await this.assertBookingLinkableUseCase.execute({
        accessibleOwners,
        id: bookingId,
        tripId,
      });
    }

    return {
      trip: {
        ...(bookingId ? { bookingId } : {}),
        currency: trip.currency ?? null,
        id: trip.id,
        owner: trip.owner,
        ownerId: trip.ownerId,
      },
    };
  }
}
