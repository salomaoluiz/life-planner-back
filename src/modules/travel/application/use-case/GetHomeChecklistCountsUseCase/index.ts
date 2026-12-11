import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  HomeChecklistCountsInput,
  HomeChecklistCountsSchema,
} from '@travel/application/dto/Checklist';
import { HomeChecklistCounts } from '@travel/domain/entity/TripChecklistItemEntity';
import { ITripChecklistRepository } from '@travel/domain/repository';

const EMPTY: HomeChecklistCounts = { done: 0, late: 0, nextDue: null, total: 0 };

// Spec 155 FR 23: the Home card counts of every BEFORE trip in ONE grouped read. A trip with no item is all zeros.
export class GetHomeChecklistCountsUseCase implements UseCaseWithParams<
  HomeChecklistCountsInput,
  Map<string, HomeChecklistCounts>
> {
  constructor(
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
  ) {}

  async execute(params: HomeChecklistCountsInput): Promise<Map<string, HomeChecklistCounts>> {
    const input = validate(HomeChecklistCountsSchema, params);
    const counts = await this.checklist.countsForTrips(input.tripIds, input.today);

    return new Map(input.tripIds.map((id) => [id, counts.get(id) ?? EMPTY]));
  }
}
