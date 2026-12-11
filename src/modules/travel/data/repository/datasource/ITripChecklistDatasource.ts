import { Prisma } from '@db/client';

export interface ChecklistCountRow {
  done: number;
  late: number;
  nextDue: null | string;
  total: number;
  tripId: string;
}
export interface ITripChecklistDatasource {
  countByTrip(tripId: string): Promise<number>;
  countsForTrips(tripIds: string[], today: string): Promise<ChecklistCountRow[]>;
  createMany(data: Prisma.TripChecklistItemCreateManyInput[]): Promise<TripChecklistItemRow[]>;
  deleteById(id: string): Promise<void>;
  findById(id: string): Promise<null | TripChecklistItemRow>;
  listByTrip(tripId: string): Promise<TripChecklistItemRow[]>;
  lockTrip(tripId: string): Promise<void>;
  setDone(id: string, userId: null | string): Promise<TripChecklistItemRow>;
  update(
    id: string,
    data: Prisma.TripChecklistItemUncheckedUpdateInput,
  ): Promise<TripChecklistItemRow>;
}
export type TripChecklistItemRow = Prisma.TripChecklistItemGetPayload<object>;
