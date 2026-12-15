import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitBaseInput, SplitFinanceInput } from '@travel/application/dto/Split';
import { loadSplitContext, SplitContext } from '@travel/application/service/TripSplitContext';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';
import { buildSplitView, SplitView } from '@travel/domain/service/TripSplitView';

export interface GetTripSplitInput extends SplitBaseInput, SplitFinanceInput {}
export interface TripSplitResult {
  context: SplitContext;
  missingRate: string[];
  // Null while the split is not available (fewer than two groups).
  view: null | SplitView;
}

// Spec 159 FR 3, 19 to 24: the balances, items and totals, computed on read. Shares of targets that are no longer
// linked are ignored (FR 29), they are deleted by the next write.
export class GetTripSplitUseCase implements UseCaseWithParams<GetTripSplitInput, TripSplitResult> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: GetTripSplitInput): Promise<TripSplitResult> {
    const context = await loadSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );

    if (!context.available) {
      return { context, missingRate: [], view: null };
    }

    const [shares, guestExpenses] = await Promise.all([
      this.split.findShares(params.tripId),
      this.split.listGuestExpenses(params.tripId),
    ]);

    return {
      context,
      missingRate: params.missingRate,
      view: buildSplitView({
        groups: context.groups,
        guestExpenses,
        positions: context.positions,
        shares,
        targets: params.targets,
      }),
    };
  }
}
