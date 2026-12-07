import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPlacePriority } from '@travel/domain/enum';

// Spec 149. Dates are ISO days. Cost is per person, informative, in the minor units of its currency.
export interface PlaceCost {
  amount: number;
  currency: string;
}
export interface PlaceVisit {
  rating: null | number;
  recommend: boolean | null;
  visitedOn: string;
}
export interface TripPlaceEntity {
  address: null | string;
  categoryId: null | string;
  cost: null | PlaceCost;
  destinationId: null | string;
  id: string;
  mapsUrl: null | string;
  name: string;
  notes: null | string;
  openingHours: null | string;
  priority: TripPlacePriority;
  tripId: string;
  visit: null | PlaceVisit;
}
// What a write sets; `null` clears an optional field on update.
export interface TripPlaceWrite {
  address: null | string;
  categoryId: null | string;
  cost: null | PlaceCost;
  destinationId: null | string;
  mapsUrl: null | string;
  name: string;
  notes: null | string;
  openingHours: null | string;
  priority: TripPlacePriority;
}
// Spec 149 FR 19: a visited place with what the cross-trip list shows.
export interface VisitedPlaceEntity extends TripPlaceEntity {
  categoryKey: null | string;
  countryCode: string;
  destinationName: string;
  tripName: string;
  tripOwner: OwnerType;
  tripOwnerId: string;
}
