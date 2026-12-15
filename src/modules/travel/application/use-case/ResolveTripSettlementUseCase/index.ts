import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ResolveSettlementInput } from '@travel/application/dto/Settlement';
import {
  loadWritableSplitContext,
  SplitContext,
} from '@travel/application/service/TripSplitContext';
import { SettlementSide } from '@travel/domain/entity/TripSettlementEntity';
import { HOUSEHOLD_KEY, TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface ResolvedSettlementSides {
  context: SplitContext;
  from: SettlementSide;
  // Which side the household is on: it pays (FROM) or receives (TO); null for a guest to guest settlement.
  household: 'FROM' | 'TO' | null;
  to: SettlementSide;
}

function householdSide(from: SettlementSide, to: SettlementSide): 'FROM' | 'TO' | null {
  if (from.household) {
    return 'FROM';
  }

  return to.household ? 'TO' : null;
}
function refusal(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}
function sideOf(context: SplitContext, key: string): SettlementSide {
  const group = context.groups.find((candidate) => candidate.key === key);

  if (!group || (group.travelerIds.length === 0 && key !== HOUSEHOLD_KEY)) {
    throw refusal('SETTLEMENT_TRAVELER_INVALID', 'The group is not on the trip');
  }

  return { household: key === HOUSEHOLD_KEY, travelerIds: group.travelerIds };
}

// Spec 160 FR 1 to 3, 6 and section 4: the writable trip with the split enabled, both sides as people, and the finance
// mode the sides allow. The sides are stored as travelers so a later join of guests still resolves (FR 2).
export class ResolveTripSettlementUseCase implements UseCaseWithParams<
  ResolveSettlementInput,
  ResolvedSettlementSides
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: ResolveSettlementInput): Promise<ResolvedSettlementSides> {
    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );

    if (!context.settings.enabled) {
      throw refusal('SPLIT_NOT_ENABLED', 'The split is not enabled on this trip');
    }
    if (params.currency !== 'BRL' && params.currency !== context.trip.currency) {
      throw refusal('SETTLEMENT_CURRENCY_INVALID', 'Use BRL or the currency of the trip');
    }

    const from = sideOf(context, params.from);
    const to = sideOf(context, params.to);

    if (params.from === params.to) {
      throw refusal('SETTLEMENT_SAME_GROUP', 'Choose two different groups');
    }

    const household = householdSide(from, to);

    if (
      params.financeMode !== TripSettlementFinanceMode.NONE &&
      (params.kind !== TripSettlementKind.PAYMENT || household === null)
    ) {
      throw refusal(
        'SETTLEMENT_FINANCE_NOT_ALLOWED',
        'Only a payment with the household on one side can use Finances',
      );
    }

    return { context, from, household, to };
  }
}
