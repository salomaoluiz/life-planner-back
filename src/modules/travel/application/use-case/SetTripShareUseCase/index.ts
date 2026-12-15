import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SetTripShareInput } from '@travel/application/dto/Split';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import {
  assertNoSplitConflict,
  findShareTarget,
  orphanRefs,
  shareRefusal,
} from '@travel/application/service/TripSplitContext/shares';
import { TripShareEntity } from '@travel/domain/entity/TripSplitEntity';
import { TripShareMode, TripShareState, TripShareTargetKind } from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';
import { checkShare } from '@travel/domain/service/ShareAllocation';

// Spec 159 FR 7 to 13: shares (or marks as ours) one target of the trip, replacing what was stored.
export class SetTripShareUseCase implements UseCaseWithParams<SetTripShareInput, TripShareEntity> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: SetTripShareInput): Promise<TripShareEntity> {
    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );

    if (params.target.kind === TripShareTargetKind.GUEST_EXPENSE) {
      throw tripRefusal(
        'SHARE_TARGET_NOT_ALLOWED',
        'Edit the expense paid by someone else instead',
      );
    }

    const target = findShareTarget(params, params.target);

    await this.split.pruneShares(params.tripId, orphanRefs(params));
    assertNoSplitConflict(params, target, await this.split.findShares(params.tripId));

    const shared = params.state === TripShareState.SHARED;
    const mode = shared ? (params.mode ?? TripShareMode.EQUAL) : null;
    const people = shared ? (params.people ?? []) : [];

    if (shared && mode) {
      const refusal = checkShare({
        amount: target.projected
          ? people.reduce((sum, person) => sum + (person.amount ?? 0), 0)
          : target.amountBrl,
        mode,
        people,
        validTravelerIds: context.travelerIds,
      });

      if (refusal) {
        throw shareRefusal(refusal);
      }
    }

    const [saved] = await this.split.writeShares(
      params.tripId,
      { deletes: [], upserts: [{ mode, people, state: params.state, target: params.target }] },
      params.userId,
    );

    return saved;
  }
}
