import { TravelModeState, TripEntity } from '@travel/domain/entity/TripEntity';
import { TripStatus, TripTravelerKind } from '@travel/domain/enum';

function travelerOf(trip: TripEntity, userId: string) {
  return trip.travelers.find(
    (traveler) => traveler.kind === TripTravelerKind.MEMBER && traveler.userId === userId,
  );
}

// Spec 145 FR 1, 2, 8: available to a MEMBER traveler while the trip is IN_PROGRESS and its family is not archived;
// enabled unless the user turned it off. Leaving IN_PROGRESS disables it without touching the stored flag.
export function isMemberTraveler(trip: TripEntity, userId: string): boolean {
  return travelerOf(trip, userId) !== undefined;
}
export function travelModeOf(trip: TripEntity, userId: string, archived: boolean): TravelModeState {
  const traveler = travelerOf(trip, userId);
  const available = traveler !== undefined && trip.status === TripStatus.IN_PROGRESS && !archived;

  return { available, enabled: available && !traveler.travelModeOff };
}
