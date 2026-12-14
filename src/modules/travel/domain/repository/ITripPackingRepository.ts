import {
  NewPackingItem,
  PackingCategoryRow,
  PackingItemChanges,
  PackingScope,
  TripPackingItemEntity,
} from '@travel/domain/entity/TripPackingItemEntity';

export interface ITripPackingRepository {
  countByTrip(tripId: string): Promise<number>;
  // ONE grouped statement (spec 156 `summary=true`).
  countCategories(tripId: string): Promise<PackingCategoryRow[]>;
  createMany(
    tripId: string,
    items: NewPackingItem[],
    userId: string,
  ): Promise<TripPackingItemEntity[]>;
  deleteById(id: string): Promise<void>;
  findById(id: string): Promise<null | TripPackingItemEntity>;
  listByTrip(tripId: string): Promise<TripPackingItemEntity[]>;
  // One UPDATE: every item whose category key is `fromKey` takes the new text and key. Returns how many changed.
  renameCategory(
    tripId: string,
    fromKey: string,
    to: { category: string; categoryKey: string },
  ): Promise<{ ids: string[] }>;
  // Clears or sets `packed_*` once (a packed item keeps the first values).
  setPacked(id: string, userId: null | string): Promise<TripPackingItemEntity>;
  // One UPDATE clearing `packed_*` of the items in scope. Returns how many were unticked.
  unpack(tripId: string, scope: PackingScope): Promise<number>;
  update(id: string, changes: PackingItemChanges): Promise<TripPackingItemEntity>;
  // Runs `work` in one transaction holding the row lock of the trip (spec 156 FR 21).
  withTripLock<T>(tripId: string, work: () => Promise<T>): Promise<T>;
}
