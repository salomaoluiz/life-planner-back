import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  NewPlaceCategory,
  TripPlaceCategoryEntity,
  TripPlaceCategoryWithCount,
} from '@travel/domain/entity/TripPlaceCategoryEntity';

export interface ITripPlaceCategoryRepository {
  countByOwner(owner: OwnerRef): Promise<number>;
  // Creates the category or, when the suggestion key already exists for the owner (a concurrent write), returns it.
  create(category: NewPlaceCategory): Promise<TripPlaceCategoryEntity>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerRef): Promise<number>;
  findById(id: string): Promise<null | TripPlaceCategoryEntity>;
  findByIds(ids: string[]): Promise<TripPlaceCategoryEntity[]>;
  findByNameKey(owner: OwnerRef, nameKey: string): Promise<null | TripPlaceCategoryEntity>;
  findBySuggestionKey(owner: OwnerRef, key: string): Promise<null | TripPlaceCategoryEntity>;
  // Every category of the owners with the number of places that use it, ONE grouped read.
  listWithCounts(owners: OwnerRef[]): Promise<TripPlaceCategoryWithCount[]>;
  update(
    id: string,
    changes: Partial<
      Pick<TripPlaceCategoryEntity, 'archived' | 'color' | 'icon' | 'name' | 'nameKey'>
    >,
  ): Promise<TripPlaceCategoryEntity>;
}

type OwnerRef = { owner: OwnerType; ownerId: string };
