import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface NewPlaceCategory {
  color: string;
  icon: string;
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
  suggestionKey: null | string;
}
export interface TripPlaceCategoryEntity {
  archived: boolean;
  color: string;
  icon: string;
  id: string;
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
  suggestionKey: null | string;
}
export interface TripPlaceCategoryWithCount extends TripPlaceCategoryEntity {
  placeCount: number;
}
