import { OwnerType, Prisma } from '@db/client';

export type TripPlaceRow = Prisma.TripPlaceGetPayload<object>;
export const VISITED_PLACE_INCLUDE = {
  category: { select: { name_key: true } },
  destination: { select: { country_code: true, name: true } },
  trip: {
    select: {
      destinations: { orderBy: { position: 'asc' }, select: { country_code: true }, take: 1 },
      name: true,
      owner: true,
      owner_id: true,
    },
  },
} satisfies Prisma.TripPlaceInclude;
export interface ITripPlaceDatasource {
  countByTrip(tripId: string): Promise<number>;
  create(data: Prisma.TripPlaceUncheckedCreateInput): Promise<TripPlaceRow>;
  deleteById(id: string): Promise<void>;
  findById(id: string): Promise<null | TripPlaceRow>;
  listByTrip(tripId: string): Promise<TripPlaceRow[]>;
  listVisited(owners: { owner: OwnerType; ownerId: string }[]): Promise<VisitedPlaceRow[]>;
  update(id: string, data: Prisma.TripPlaceUncheckedUpdateInput): Promise<TripPlaceRow>;
}
export type VisitedPlaceRow = Prisma.TripPlaceGetPayload<{ include: typeof VISITED_PLACE_INCLUDE }>;
