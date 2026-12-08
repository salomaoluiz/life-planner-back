import { Prisma } from '@db/client';

export interface ITripItineraryDatasource {
  // Every item of the day, booking items included (positions are dense over all of them).
  countAllByDay(tripId: string, day: Date): Promise<number>;
  countByDay(tripId: string, day: Date): Promise<number>;
  countByTrip(tripId: string): Promise<number>;
  createItem(data: Prisma.TripItineraryItemUncheckedCreateInput): Promise<TripItineraryItemRow>;
  deleteDay(tripId: string, date: Date): Promise<void>;
  deleteItem(id: string): Promise<void>;
  deleteItems(ids: string[]): Promise<void>;
  findItem(id: string): Promise<null | TripItineraryItemRow>;
  listDays(tripId: string): Promise<TripItineraryDayRow[]>;
  listItems(tripId: string): Promise<TripItineraryItemRow[]>;
  lockTrip(tripId: string): Promise<void>;
  setOrder(itemIds: string[]): Promise<void>;
  updateItem(
    id: string,
    data: Prisma.TripItineraryItemUncheckedUpdateInput,
  ): Promise<TripItineraryItemRow>;
  upsertDay(
    tripId: string,
    date: Date,
    data: { destination_id: null | string; title: null | string },
  ): Promise<TripItineraryDayRow>;
}
export type TripItineraryDayRow = Prisma.TripItineraryDayGetPayload<object>;
export type TripItineraryItemRow = Prisma.TripItineraryItemGetPayload<object>;
