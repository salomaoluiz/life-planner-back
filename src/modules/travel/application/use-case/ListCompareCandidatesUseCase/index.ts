import { BadRequestException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ListCompareCandidatesInput,
  ListCompareCandidatesSchema,
} from '@travel/application/dto/Trip';
import { isPlannedTrip, TripEntity } from '@travel/domain/entity/TripEntity';
import { TripGroup, TRIPS_PAGE_SIZE } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { defaultSelection } from '@travel/domain/service/TripComparison';
import { formatCursor, parseCursor } from '@travel/domain/service/TripRules';

export interface ListCompareCandidatesOutput {
  // Only on the first page: the most recent finished trips.
  defaultIds: string[];
  items: TripEntity[];
  nextCursor: null | string;
}

// Spec 148 FR 16: the trips the caller reads (archived families included) but IDEA, newest start first, pages of 30.
export class ListCompareCandidatesUseCase implements UseCaseWithParams<
  ListCompareCandidatesInput,
  ListCompareCandidatesOutput
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: ListCompareCandidatesInput): Promise<ListCompareCandidatesOutput> {
    const input = validate(ListCompareCandidatesSchema, params);

    if (input.cursor !== undefined && parseCursor(TripGroup.PAST, input.cursor) === null) {
      throw new BadRequestException('Invalid cursor');
    }

    const page = await this.trips.listCandidates({
      cursor: input.cursor,
      limit: TRIPS_PAGE_SIZE,
      owners: input.accessibleOwners,
    });
    const last = page.items[page.items.length - 1];

    return {
      defaultIds:
        input.cursor === undefined ? defaultSelection(page.items.filter(isPlannedTrip)) : [],
      items: page.items,
      nextCursor: page.hasMore && last ? formatCursor(TripGroup.PAST, last) : null,
    };
  }
}
