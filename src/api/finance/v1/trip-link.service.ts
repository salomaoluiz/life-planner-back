import { Injectable } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';

export interface TripLinkRef {
  id: string;
  owner: OwnerType;
  ownerId: string;
}

// Spec 144 rule 8: the finance create routes accept an optional `tripId`. Travel says whether the caller reads (and may
// write) that trip (`404 TRIP_NOT_FOUND`, `422` archived family); the finance use case then checks the owner rules.
@Injectable()
export class TripLinkService {
  constructor(private readonly assertTripLinkableUseCase: AssertTripLinkableUseCase) {}

  async resolve(
    accessibleOwners: OwnerAccess[],
    tripId: string | undefined,
  ): Promise<{ trip?: TripLinkRef }> {
    if (!tripId) {
      return {};
    }

    const trip = await this.assertTripLinkableUseCase.execute({
      accessibleOwners,
      id: tripId,
      write: true,
    });

    return { trip: { id: trip.id, owner: trip.owner, ownerId: trip.ownerId } };
  }
}
