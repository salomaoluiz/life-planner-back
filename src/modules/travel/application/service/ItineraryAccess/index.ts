import { ConflictException, NotFoundException } from '@nestjs/common';

import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { PlannedTrip } from '@travel/domain/entity/TripEntity';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { ITripItineraryRepository, ITripRepository } from '@travel/domain/repository';

export function staleOrder(): ConflictException {
  return new ConflictException({
    code: 'ITINERARY_ORDER_STALE',
    message: 'The day changed, reload it',
    statusCode: 409,
  });
}

// Spec 150 section 4: an item has no owner of its own; whoever reads the trip reads it (404 otherwise) and whoever
// writes the trip writes it (an archived family is read only, 422).
export function dayItems(items: TripItineraryItemEntity[], day: string): TripItineraryItemEntity[] {
  return items.filter((item) => item.day === day).sort((a, b) => a.position - b.position);
}
export async function loadItemOfTrip(
  itinerary: ITripItineraryRepository,
  trips: ITripRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<{ item: TripItineraryItemEntity; trip: PlannedTrip }> {
  const item = await itinerary.findItem(id);

  if (!item) {
    throw new NotFoundException();
  }

  const trip = await loadReadableTrip(trips, accessibleOwners, item.tripId);

  ensureOwnerWritable(accessibleOwners, trip);

  return { item, trip: requirePlanned(trip) };
}
