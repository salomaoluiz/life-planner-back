import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';

// Spec 162 FR 1: everything exists only for a trip with a destination currency other than BRL.
export function requireTripCurrency(trip: Pick<TripEntity, 'currency'>): string {
  if (!trip.currency || trip.currency === 'BRL') {
    throw tripRefusal('TRIP_HAS_NO_CURRENCY', 'The trip has no destination currency');
  }

  return trip.currency;
}
// Spec 162 section 4: an archived family and a CANCELLED trip are read only (same codes as 143).
export function ensureCurrencyWritable(accessibleOwners: OwnerAccess[], trip: TripEntity): void {
  ensureOwnerWritable(accessibleOwners, trip);

  if (trip.status === TripStatus.CANCELLED) {
    throw tripRefusal('TRIP_CANCELLED_READ_ONLY', 'A cancelled trip is read only');
  }
}
