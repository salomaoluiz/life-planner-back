import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { FindHomeTripsInput, FindHomeTripsSchema } from '@travel/application/dto/Trip';
import { toTripView } from '@travel/application/service/TripAccess';
import { TripView } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';
import {
  HomeMoment,
  HomePlacement,
  placementOf,
  rankHomeTrips,
} from '@travel/domain/service/TripHomeMoment';

export interface FindHomeTripsResult {
  cards: HomeCardTrip[];
  moreCount: number;
  placement: HomePlacement | null;
}
export interface HomeCardTrip {
  moment: HomeMoment;
  trip: TripView;
}

// Spec 154 FR 1, 2, 3, 21: the trips that need attention today for a MEMBER traveler, ranked by the pure
// `TripHomeMoment` (two cards, the rest counted). The ranking reads light rows; the full trip is read only for the
// shown cards (ONE more query).
export class FindHomeTripsUseCase implements UseCaseWithParams<
  FindHomeTripsInput,
  FindHomeTripsResult
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: FindHomeTripsInput): Promise<FindHomeTripsResult> {
    const input = validate(FindHomeTripsSchema, params);
    const owners = this.ownersOf(input);
    const candidates = await this.trips.findHomeCandidates(input.userId, owners, input.today);
    const { cards, moreCount } = rankHomeTrips(candidates, input.today);

    if (cards.length === 0) {
      return { cards: [], moreCount: 0, placement: null };
    }

    const found = new Map(
      (await this.trips.findByIds(cards.map((card) => card.id))).map((trip) => [trip.id, trip]),
    );
    const shown = cards.flatMap((card) => {
      const trip = found.get(card.id);

      return trip
        ? [{ moment: card.moment, trip: toTripView(trip, input.accessibleOwners, input.today) }]
        : [];
    });

    return {
      cards: shown,
      moreCount,
      placement: placementOf(shown.map((card) => card.trip)),
    };
  }

  private ownersOf(input: ReturnType<typeof FindHomeTripsSchema.parse>) {
    if (!input.ownerIds) {
      return input.accessibleOwners;
    }

    const wanted = new Set(input.ownerIds);
    const known = new Set(input.accessibleOwners.map((access) => access.ownerId));

    if (input.ownerIds.some((id) => !known.has(id))) {
      throw new ForbiddenException('Owner not readable');
    }

    return input.accessibleOwners.filter((access) => wanted.has(access.ownerId));
  }
}
