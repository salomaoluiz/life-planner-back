import { TripBookingEntity, TripBookingWrite } from '@travel/domain/entity/TripBookingEntity';

export interface ITripBookingRepository {
  countByTrip(tripId: string): Promise<number>;
  create(tripId: string, booking: TripBookingWrite, creatorId: string): Promise<TripBookingEntity>;
  // Returns the storage keys of the attachments that went with it (spec 152 FR 18; the caller deletes the files).
  delete(id: string): Promise<string[]>;
  findById(id: string): Promise<null | TripBookingEntity>;
  // Every booking of the trip with its traveler ids (at most 200), unsorted.
  listByTrip(tripId: string): Promise<TripBookingEntity[]>;
  save(id: string, booking: TripBookingWrite): Promise<TripBookingEntity>;
}
