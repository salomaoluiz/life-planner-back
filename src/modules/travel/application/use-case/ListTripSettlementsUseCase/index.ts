import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SettlementBaseInput } from '@travel/application/dto/Settlement';
import { loadSplitContext, SplitContext } from '@travel/application/service/TripSplitContext';
import { TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { SETTLEMENTS_PAGE } from '@travel/domain/enum';
import {
  ITripRepository,
  ITripSettlementRepository,
  ITripSplitRepository,
} from '@travel/domain/repository';

export interface ListTripSettlementsInput extends SettlementBaseInput {
  cursor?: string;
  travelerId?: string;
}
export interface ListTripSettlementsResult {
  context: SplitContext;
  items: TripSettlementEntity[];
  nextCursor: null | string;
}

// Spec 160 section 7: newest first, keyset pages of 50, optionally the ones a traveler is on.
export class ListTripSettlementsUseCase implements UseCaseWithParams<
  ListTripSettlementsInput,
  ListTripSettlementsResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: ListTripSettlementsInput): Promise<ListTripSettlementsResult> {
    const context = await loadSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );
    const rows = await this.settlements.list(params.tripId, {
      cursor: params.cursor,
      limit: SETTLEMENTS_PAGE + 1,
      travelerId: params.travelerId,
    });
    const items = rows.slice(0, SETTLEMENTS_PAGE);
    const last = items[items.length - 1];

    return {
      context,
      items,
      nextCursor: rows.length > SETTLEMENTS_PAGE && last ? `${last.date}|${last.id}` : null,
    };
  }
}
