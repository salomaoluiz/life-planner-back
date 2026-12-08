import { TripBookingEntity, TripBookingWrite } from '@travel/domain/entity/TripBookingEntity';

export interface ITripBookingRepository {
  countByTrip(tripId: string): Promise<number>;
  create(tripId: string, booking: TripBookingWrite, creatorId: string): Promise<TripBookingEntity>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<null | TripBookingEntity>;
  // Every booking of the trip with its traveler ids (at most 200), unsorted.
  listByTrip(tripId: string): Promise<TripBookingEntity[]>;
  save(id: string, booking: TripBookingWrite): Promise<TripBookingEntity>;
}
