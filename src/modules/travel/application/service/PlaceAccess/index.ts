import { NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable, loadReadableTrip } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { ITripPlaceRepository, ITripRepository } from '@travel/domain/repository';

// Spec 149 section 4: a place has no owner of its own; whoever reads the trip reads it (404 otherwise, never saying
// which ids exist) and whoever writes the trip writes it (an archived family is read only, 422).
export async function loadPlaceOfTrip(
  places: ITripPlaceRepository,
  trips: ITripRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
  write: boolean,
): Promise<{ place: TripPlaceEntity; trip: TripEntity }> {
  const place = await places.findById(id);

  if (!place) {
    throw new NotFoundException();
  }

  const trip = await loadReadableTrip(trips, accessibleOwners, place.tripId);

  if (write) {
    ensureOwnerWritable(accessibleOwners, trip);
  }

  return { place, trip };
}
