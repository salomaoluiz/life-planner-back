import { Inject } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { SettlementDirection, SettlementRowCandidate } from '@finance/domain/entity/SettlementRow';
import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { addDays } from '@finance/domain/service/RecurrenceSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export const SETTLEMENT_CANDIDATES_LIMIT = 50;
export const SETTLEMENT_CANDIDATES_WINDOW_DAYS = 30;

export interface FindSettlementLinkCandidatesInput {
  accessibleOwners: OwnerAccess[];
  currency: string;
  date: string;
  direction: SettlementDirection;
  tripId: string;
}

// Spec 160 FR 9: same direction and currency, within ±30 days of the settlement date, newest first, at most 50.
export class FindSettlementLinkCandidatesUseCase implements UseCaseWithParams<
  FindSettlementLinkCandidatesInput,
  SettlementRowCandidate[]
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: FindSettlementLinkCandidatesInput): Promise<SettlementRowCandidate[]> {
    return this.repository.findCandidates({
      currency: params.currency,
      direction: params.direction,
      from: addDays(params.date, -SETTLEMENT_CANDIDATES_WINDOW_DAYS),
      limit: SETTLEMENT_CANDIDATES_LIMIT,
      owners: params.accessibleOwners.filter((owner) => !owner.archived),
      to: addDays(params.date, SETTLEMENT_CANDIDATES_WINDOW_DAYS),
      tripId: params.tripId,
    });
  }
}
