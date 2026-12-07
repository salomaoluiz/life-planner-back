import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  PlaceVisit,
  TripPlaceEntity,
  TripPlaceWrite,
  VisitedPlaceEntity,
} from '@travel/domain/entity/TripPlaceEntity';

export interface ITripPlaceRepository {
  clearVisit(id: string): Promise<TripPlaceEntity>;
  countByTrip(tripId: string): Promise<number>;
  create(tripId: string, place: TripPlaceWrite, creatorId: string): Promise<TripPlaceEntity>;
  deleteById(id: string): Promise<void>;
  findById(id: string): Promise<null | TripPlaceEntity>;
  listByTrip(tripId: string): Promise<TripPlaceEntity[]>;
  // Every visited place of the trips of the owners (the use case filters, orders and pages them).
  listVisited(owners: { owner: OwnerType; ownerId: string }[]): Promise<VisitedPlaceEntity[]>;
  setVisit(id: string, visit: PlaceVisit): Promise<TripPlaceEntity>;
  update(id: string, place: TripPlaceWrite): Promise<TripPlaceEntity>;
}
