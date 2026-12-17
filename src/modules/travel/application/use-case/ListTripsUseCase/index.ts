import { BadRequestException, ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ListTripsInput, ListTripsSchema } from '@travel/application/dto/Trip';
import { toTripView } from '@travel/application/service/TripAccess';
import { TripCounts, TripView } from '@travel/domain/entity/TripEntity';
import { TRIPS_PAGE_SIZE, TripStatus } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { formatCursor, parseCursor } from '@travel/domain/service/TripRules';

export interface ListTripsOutput {
  counts: TripCounts;
  items: TripView[];
  nextCursor: null | string;
}

// Spec 143 FR 19-20: keyset pages of 30 plus the counts of the same owner filter. Archived families are listed
// (read only); an `ownerId` the caller cannot read is 403.
export class ListTripsUseCase implements UseCaseWithParams<ListTripsInput, ListTripsOutput> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: ListTripsInput): Promise<ListTripsOutput> {
    const input = validate(ListTripsSchema, params);
    const owners =
      input.ownerId === undefined
        ? input.accessibleOwners
        : input.accessibleOwners.filter((access) => access.ownerId === input.ownerId);

    if (input.ownerId !== undefined && owners.length === 0) {
      throw new ForbiddenException('You cannot read this owner');
    }
    if (input.cursor !== undefined && parseCursor(input.group, input.cursor) === null) {
      throw new BadRequestException('Invalid cursor');
    }

    const [page, counts] = await Promise.all([
      this.trips.list({
        cursor: input.cursor,
        group: input.group,
        includeCancelled: input.includeCancelled,
        limit: TRIPS_PAGE_SIZE,
        owners,
      }),
      this.trips.count(owners),
    ]);
    const ideaIds = page.items
      .filter((trip) => trip.status === TripStatus.IDEA)
      .map((trip) => trip.id);
    const placeCounts = ideaIds.length > 0 ? ((await this.trips.countPlaces(ideaIds)) ?? {}) : {};
    const last = page.items[page.items.length - 1];

    return {
      counts,
      items: page.items.map((trip) =>
        toTripView(trip, input.accessibleOwners, input.today, placeCounts[trip.id] ?? 0),
      ),
      nextCursor: page.hasMore && last ? formatCursor(input.group, last) : null,
    };
  }
}
