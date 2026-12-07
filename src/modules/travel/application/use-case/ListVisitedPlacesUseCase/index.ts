import { BadRequestException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ListVisitedPlacesInput, ListVisitedPlacesSchema } from '@travel/application/dto/Place';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { VisitedPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { VISITED_PLACES_PAGE_SIZE } from '@travel/domain/enum';
import { ITripPlaceCategoryRepository, ITripPlaceRepository } from '@travel/domain/repository';
import { placeNameKey } from '@travel/domain/service/PlaceNameKey';
import {
  compareVisited,
  formatVisitedCursor,
  parseVisitedCursor,
} from '@travel/domain/service/VisitedPlaceCursor';

export interface VisitedPlacesResult {
  categories: TripPlaceCategoryEntity[];
  items: VisitedPlaceEntity[];
  nextCursor: null | string;
}

// Spec 149 FR 19, 20: every visited place of every trip the caller reads, filtered and paged by keyset.
export class ListVisitedPlacesUseCase implements UseCaseWithParams<
  ListVisitedPlacesInput,
  VisitedPlacesResult
> {
  constructor(
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: ListVisitedPlacesInput): Promise<VisitedPlacesResult> {
    const input = validate(ListVisitedPlacesSchema, params);
    const cursor = input.cursor ? parseVisitedCursor(input.cursor) : null;

    if (input.cursor && !cursor) {
      throw new BadRequestException('The cursor is not valid');
    }

    const term = input.q ? placeNameKey(input.q) : '';
    const rows = (await this.places.listVisited(input.accessibleOwners))
      .filter(
        (place) =>
          (!input.categoryKey || place.categoryKey === input.categoryKey) &&
          (!input.minRating || (place.visit?.rating ?? 0) >= input.minRating) &&
          (!input.recommended || place.visit?.recommend === true) &&
          (!term || placeNameKey(place.name).includes(term)),
      )
      .map((place) => ({ place, sort: sortKey(place) }))
      .sort((a, b) => compareVisited(a.sort, b.sort))
      .filter((entry) => !cursor || compareVisited(entry.sort, cursor) > 0)
      .map((entry) => entry.place);
    const items = rows.slice(0, VISITED_PLACES_PAGE_SIZE);
    const categoryIds = [...new Set(items.flatMap((place) => place.categoryId ?? []))];

    return {
      categories: categoryIds.length ? await this.categories.findByIds(categoryIds) : [],
      items,
      nextCursor: rows.length > items.length ? formatVisitedCursor(items[items.length - 1]) : null,
    };
  }
}

function sortKey(place: VisitedPlaceEntity) {
  return {
    countryCode: place.countryCode,
    destinationName: place.destinationName,
    id: place.id,
    visitedOn: place.visit?.visitedOn ?? '',
  };
}
