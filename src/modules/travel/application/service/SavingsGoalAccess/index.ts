import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';

// Spec 161 section 4: the goal is edited by whoever edits the trip; an archived family (422) and a CANCELLED or DONE
// trip (the goal is a result after departure) refuse the write. Delete stays allowed on a DONE trip.
export function ensureGoalWritable(
  accessibleOwners: OwnerAccess[],
  trip: TripEntity,
  allowDone = false,
): void {
  ensureOwnerWritable(accessibleOwners, trip);

  if (trip.status === TripStatus.CANCELLED) {
    throw tripRefusal('TRIP_CANCELLED_READ_ONLY', 'A cancelled trip is read only');
  }
  if (trip.status === TripStatus.DONE && !allowDone) {
    throw tripRefusal('TRIP_DONE_READ_ONLY', 'The savings goal of a finished trip is read only');
  }
}
