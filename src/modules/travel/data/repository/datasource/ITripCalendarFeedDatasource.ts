import { Prisma } from '@db/client';

export interface ITripCalendarFeedDatasource {
  create(data: Prisma.TripCalendarFeedUncheckedCreateInput): Promise<TripCalendarFeedRow>;
  delete(tripId: string, userId: string): Promise<void>;
  findById(id: string): Promise<null | TripCalendarFeedRow>;
  findByTripAndUser(tripId: string, userId: string): Promise<null | TripCalendarFeedRow>;
  rotate(id: string, now: Date): Promise<TripCalendarFeedRow>;
  touchFetched(id: string, now: Date, olderThan: Date): Promise<void>;
  update(
    id: string,
    data: Prisma.TripCalendarFeedUncheckedUpdateInput,
  ): Promise<TripCalendarFeedRow>;
}
export type TripCalendarFeedRow = Prisma.TripCalendarFeedGetPayload<object>;
