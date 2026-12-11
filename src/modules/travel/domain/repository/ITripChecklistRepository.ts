import {
  ChecklistItemChanges,
  HomeChecklistCounts,
  NewChecklistItem,
  TripChecklistItemEntity,
} from '@travel/domain/entity/TripChecklistItemEntity';

export interface ITripChecklistRepository {
  // Clears `done_*` (userId null) or sets them once; ticking a done item keeps the first `done_by`/`done_at`.
  countByTrip(tripId: string): Promise<number>;
  setDone(id: string, userId: null | string): Promise<TripChecklistItemEntity>;
  // ONE grouped statement for every trip (the Home card). A trip without items is absent from the map.
  countsForTrips(tripIds: string[], today: string): Promise<Map<string, HomeChecklistCounts>>;
  createMany(
    tripId: string,
    items: NewChecklistItem[],
    userId: string,
  ): Promise<TripChecklistItemEntity[]>;
  deleteById(id: string): Promise<void>;
  findById(id: string): Promise<null | TripChecklistItemEntity>;
  listByTrip(tripId: string): Promise<TripChecklistItemEntity[]>;
  update(id: string, changes: ChecklistItemChanges): Promise<TripChecklistItemEntity>;
  // Runs `work` in one transaction holding the row lock of the trip (spec 155 FR 16).
  withTripLock<T>(tripId: string, work: () => Promise<T>): Promise<T>;
}
