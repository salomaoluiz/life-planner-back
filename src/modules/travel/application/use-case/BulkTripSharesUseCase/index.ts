import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { BulkShareAction, SplitFinanceInput, SplitWriteInput } from '@travel/application/dto/Split';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import { orphanRefs } from '@travel/application/service/TripSplitContext/shares';
import { ShareTargetRef, TripShareInput } from '@travel/domain/entity/TripSplitEntity';
import {
  MAX_BULK_TARGETS,
  TripShareMode,
  TripShareState,
  TripShareTargetKind,
} from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface BulkTripSharesInput extends SplitWriteInput {
  action: BulkShareAction;
  finance: SplitFinanceInput;
  // Every target still without a split (instead of `refs`).
  filter?: 'UNDECIDED';
  // The chosen targets, at most 200.
  refs?: ShareTargetRef[];
}

function keyOf(ref: ShareTargetRef): string {
  return `${ref.kind}:${ref.id}`;
}

// Spec 159 FR 23: "Split equally among everyone", "Mark as ours" and "Back to without split" on many targets.
// A target that cannot take the change (unknown, a transfer, a split conflict) is skipped, never an error.
export class BulkTripSharesUseCase implements UseCaseWithParams<
  BulkTripSharesInput,
  { changed: number }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: BulkTripSharesInput): Promise<{ changed: number }> {
    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );

    if ((params.refs?.length ?? 0) > MAX_BULK_TARGETS) {
      throw tripRefusal('SPLIT_BULK_LIMIT', 'Up to 200 items at a time');
    }

    await this.split.pruneShares(params.tripId, orphanRefs(params.finance));

    const shares = await this.split.findShares(params.tripId);
    const shared = new Set(shares.map((share) => keyOf(share.target)));
    const targets = params.finance.targets;
    const byKey = new Map(targets.map((target) => [keyOf(target), target]));
    const wholeShared = new Set(
      shares
        .filter((share) => share.target.kind === TripShareTargetKind.SPLIT)
        .map((share) => share.target.id),
    );
    const requested = params.filter
      ? targets
          .filter((target) => !shared.has(keyOf(target)))
          .map((target) => ({ id: target.id, kind: target.kind }))
      : (params.refs ?? []);
    const usable = requested.filter((ref) => {
      const target = byKey.get(keyOf(ref));

      if (!target) {
        return false;
      }
      if (target.parentSplitId && wholeShared.has(target.parentSplitId)) {
        return false;
      }

      // A split with a shared part, or a part of a split whose whole is undecided and the filter picked both.
      return !(
        target.kind === TripShareTargetKind.SPLIT &&
        targets.some((part) => part.parentSplitId === target.id && shared.has(keyOf(part)))
      );
    });
    const filtered = params.filter
      ? usable.filter((ref) => {
          const target = byKey.get(keyOf(ref));

          // By filter a split is taken whole: its parts are not listed separately.
          return !target?.parentSplitId;
        })
      : usable;

    if (params.action === 'UNDECIDED') {
      await this.split.writeShares(
        params.tripId,
        { deletes: filtered, upserts: [] },
        params.userId,
      );

      return { changed: filtered.length };
    }

    const upserts: TripShareInput[] = filtered.map((target) =>
      params.action === 'OURS'
        ? { mode: null, people: [], state: TripShareState.OURS, target }
        : {
            mode: TripShareMode.EQUAL,
            people: context.travelerIds.map((travelerId) => ({
              amount: null,
              travelerId,
              weight: null,
            })),
            state: TripShareState.SHARED,
            target,
          },
    );

    await this.split.writeShares(params.tripId, { deletes: [], upserts }, params.userId);

    return { changed: upserts.length };
  }
}
