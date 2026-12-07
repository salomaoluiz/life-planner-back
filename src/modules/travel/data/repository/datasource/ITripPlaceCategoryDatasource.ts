import { OwnerType, Prisma } from '@db/client';

export interface ITripPlaceCategoryDatasource {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  create(data: TripPlaceCategoryCreateData): Promise<null | TripPlaceCategoryRow>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  findById(id: string): Promise<null | TripPlaceCategoryRow>;
  findByIds(ids: string[]): Promise<TripPlaceCategoryRow[]>;
  findByNameKey(
    owner: OwnerType,
    ownerId: string,
    nameKey: string,
  ): Promise<null | TripPlaceCategoryRow>;
  findBySuggestionKey(
    owner: OwnerType,
    ownerId: string,
    key: string,
  ): Promise<null | TripPlaceCategoryRow>;
  listWithCounts(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<TripPlaceCategoryCountRow[]>;
  update(id: string, data: Prisma.TripPlaceCategoryUpdateInput): Promise<TripPlaceCategoryRow>;
}
export interface TripPlaceCategoryCountRow extends TripPlaceCategoryRow {
  placeCount: number;
}
export interface TripPlaceCategoryCreateData {
  color: string;
  icon: string;
  name: string;
  name_key: string;
  owner: OwnerType;
  owner_id: string;
  suggestion_key: null | string;
}
export type TripPlaceCategoryRow = Prisma.TripPlaceCategoryGetPayload<object>;
