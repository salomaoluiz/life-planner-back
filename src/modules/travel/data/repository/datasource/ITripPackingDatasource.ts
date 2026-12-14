import { Prisma } from '@db/client';

export interface ITripPackingDatasource {
  countByTrip(tripId: string): Promise<number>;
  countCategories(tripId: string): Promise<PackingCategoryCountRow[]>;
  createMany(data: Prisma.TripPackingItemCreateManyInput[]): Promise<TripPackingItemRow[]>;
  deleteById(id: string): Promise<void>;
  findById(id: string): Promise<null | TripPackingItemRow>;
  listByTrip(tripId: string): Promise<TripPackingItemRow[]>;
  lockTrip(tripId: string): Promise<void>;
  renameCategory(
    tripId: string,
    fromKey: string,
    to: { category: string; categoryKey: string },
  ): Promise<string[]>;
  setPacked(id: string, userId: null | string): Promise<TripPackingItemRow>;
  // `travelerId`: undefined = every item, null = the shared ones, an id = that traveler's.
  unpack(tripId: string, travelerId: null | string | undefined): Promise<number>;
  update(id: string, data: Prisma.TripPackingItemUncheckedUpdateInput): Promise<TripPackingItemRow>;
}
export interface PackingCategoryCountRow {
  category: string;
  categoryKey: string;
  packed: number;
  toBuy: number;
  total: number;
}
export type TripPackingItemRow = Prisma.TripPackingItemGetPayload<object>;
