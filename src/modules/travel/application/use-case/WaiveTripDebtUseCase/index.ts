import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitFinanceInput, SplitWriteInput } from '@travel/application/dto/Split';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import { GetTripSplitUseCase } from '@travel/application/use-case/GetTripSplitUseCase';
import { SettlementSide, TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { HOUSEHOLD_KEY, TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';
import {
  ITripRepository,
  ITripSettlementRepository,
  ITripSplitRepository,
} from '@travel/domain/repository';
import { planWaive } from '@travel/domain/service/SettlementSuggestion';
import { SplitGroup } from '@travel/domain/service/SplitGroups';

export interface WaiveTripDebtInput extends SplitFinanceInput, SplitWriteInput {
  group: string;
  today: string;
}

function sideOf(groups: SplitGroup[], key: string): SettlementSide {
  const group = groups.find((candidate) => candidate.key === key);

  return { household: key === HOUSEHOLD_KEY, travelerIds: group?.travelerIds ?? [] };
}

// Spec 160 FR 15: waives the debt of one group: one WAIVED settlement per creditor, in suggestion order, BRL, today.
export class WaiveTripDebtUseCase implements UseCaseWithParams<
  WaiveTripDebtInput,
  TripSettlementEntity[]
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
    private readonly getTripSplit: GetTripSplitUseCase,
  ) {}

  async execute(params: WaiveTripDebtInput): Promise<TripSettlementEntity[]> {
    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );
    const { settlement } = await this.getTripSplit.execute(params);
    const nets = (settlement?.groups ?? []).map((group, position) => ({
      key: group.key,
      net: group.net,
      position,
    }));
    const plan = planWaive({ groupKey: params.group, nets });

    if (plan.length === 0) {
      throw new UnprocessableEntityException({
        code: 'SETTLEMENT_NOTHING_TO_WAIVE',
        message: 'This group does not owe anything',
        statusCode: 422,
      });
    }

    const created: TripSettlementEntity[] = [];

    for (const item of plan) {
      created.push(
        await this.settlements.create(
          params.tripId,
          {
            amount: item.amount,
            amountBrl: item.amount,
            currency: 'BRL',
            date: params.today,
            financeMode: TripSettlementFinanceMode.NONE,
            from: sideOf(context.groups, params.group),
            fxRate: null,
            fxRateSource: null,
            kind: TripSettlementKind.WAIVED,
            linkedPreviousCategoryId: null,
            note: null,
            to: sideOf(context.groups, item.to),
            transactionId: null,
          },
          params.userId,
        ),
      );
    }

    return created;
  }
}
