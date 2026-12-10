import { Prisma } from '@db/client';

export interface ITripBookingDatasource {
  count(tripId: string): Promise<number>;
  create(
    data: Prisma.TripBookingUncheckedCreateInput,
    travelerIds: string[],
  ): Promise<TripBookingRow>;
  delete(id: string): Promise<string[]>;
  findById(id: string): Promise<null | TripBookingRow>;
  list(tripId: string): Promise<TripBookingRow[]>;
  update(
    id: string,
    data: Prisma.TripBookingUncheckedUpdateInput,
    travelerIds: string[],
  ): Promise<TripBookingRow>;
}
export type TripBookingRow = Prisma.TripBookingGetPayload<{
  include: { travelers: { select: { traveler_id: true } } };
}>;
