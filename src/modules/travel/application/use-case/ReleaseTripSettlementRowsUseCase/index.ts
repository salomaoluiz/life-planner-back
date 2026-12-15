import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripSettlementFinanceMode } from '@travel/domain/enum';
import { ITripRepository, ITripSettlementRepository } from '@travel/domain/repository';

export interface TripSettlementRows {
  // CREATE rows are deleted, LINK rows released (spec 160 FR 28).
  created: string[];
  linked: { previousCategoryId: null | string; transactionId: string }[];
}

// Spec 160 FR 28: the finance rows a trip delete has to clean before its settlements cascade.
export class ReleaseTripSettlementRowsUseCase implements UseCaseWithParams<
  { accessibleOwners: OwnerAccess[]; tripId: string },
  TripSettlementRows
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: {
    accessibleOwners: OwnerAccess[];
    tripId: string;
  }): Promise<TripSettlementRows> {
    await loadWritableTrip(this.trips, params.accessibleOwners, params.tripId);

    const all = await this.settlements.findAll(params.tripId);
    const rows: TripSettlementRows = { created: [], linked: [] };

    for (const settlement of all) {
      if (!settlement.transactionId) {
        continue;
      }
      if (settlement.financeMode === TripSettlementFinanceMode.CREATE) {
        rows.created.push(settlement.transactionId);
      } else if (settlement.financeMode === TripSettlementFinanceMode.LINK) {
        rows.linked.push({
          previousCategoryId: settlement.linkedPreviousCategoryId,
          transactionId: settlement.transactionId,
        });
      }
    }

    return rows;
  }
}
