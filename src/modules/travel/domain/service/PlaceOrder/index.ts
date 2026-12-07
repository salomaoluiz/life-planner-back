import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';

const RANK: Record<TripPlacePriority, number> = {
  [TripPlacePriority.MAYBE]: 2,
  [TripPlacePriority.MUST]: 0,
  [TripPlacePriority.WANT]: 1,
};

// Spec 149 FR 14: not visited first, then priority, then name.
export function countPlaces(places: TripPlaceEntity[]) {
  return {
    must: places.filter((place) => place.priority === TripPlacePriority.MUST).length,
    total: places.length,
    visited: places.filter((place) => place.visit !== null).length,
  };
}
export function orderPlaces(places: TripPlaceEntity[]): TripPlaceEntity[] {
  return [...places].sort(
    (a, b) =>
      Number(a.visit !== null) - Number(b.visit !== null) ||
      RANK[a.priority] - RANK[b.priority] ||
      a.name.localeCompare(b.name),
  );
}
