import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitBaseInput, SplitFinanceInput } from '@travel/application/dto/Split';
import { loadSplitContext, SplitContext } from '@travel/application/service/TripSplitContext';
import {
  ITripRepository,
  ITripSettlementRepository,
  ITripSplitRepository,
} from '@travel/domain/repository';
import { buildSettlementView, SettlementView } from '@travel/domain/service/TripSettlementView';
import { buildSplitView, SplitView } from '@travel/domain/service/TripSplitView';

export interface GetTripSplitInput extends SplitBaseInput, SplitFinanceInput {}
export interface TripSplitResult {
  context: SplitContext;
  missingRate: string[];
  // Spec 160: balances after settlements, the suggestion and the settled flags (null with the view).
  settlement: null | SettlementView;
  // Null while the split is not available (fewer than two groups).
  view: null | SplitView;
}

// Spec 159 FR 3, 19 to 24: the balances, items and totals, computed on read. Shares of targets that are no longer
// linked are ignored (FR 29), they are deleted by the next write.
export class GetTripSplitUseCase implements UseCaseWithParams<GetTripSplitInput, TripSplitResult> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: GetTripSplitInput): Promise<TripSplitResult> {
    const context = await loadSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );

    if (!context.available) {
      return { context, missingRate: [], settlement: null, view: null };
    }

    const [shares, guestExpenses, settlements] = await Promise.all([
      this.split.findShares(params.tripId),
      this.split.listGuestExpenses(params.tripId),
      this.settlements.findAll(params.tripId),
    ]);
    const view = buildSplitView({
      groups: context.groups,
      guestExpenses,
      positions: context.positions,
      shares,
      targets: params.targets,
    });

    return {
      context,
      missingRate: params.missingRate,
      settlement: buildSettlementView({
        balances: view.balance.groups,
        groups: context.groups,
        hasSplitData: view.counts.shared + view.counts.guestExpenses > 0,
        settlements,
      }),
      view,
    };
  }
}
