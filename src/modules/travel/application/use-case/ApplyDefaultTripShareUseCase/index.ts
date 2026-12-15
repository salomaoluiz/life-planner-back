import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { buildContext } from '@travel/application/service/TripSplitContext';
import { ShareTargetRef } from '@travel/domain/entity/TripSplitEntity';
import { TripShareDefaultRule, TripShareMode, TripShareState } from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface ApplyDefaultTripShareInput {
  targets: ShareTargetRef[];
  tripId: string;
}

// Spec 159 FR 5: while the split is on with EQUAL_ALL, a target that becomes linked gets a SHARED / EQUAL share with
// every traveler. Internal (the caller already authorized the link); nothing is recorded in the history.
export class ApplyDefaultTripShareUseCase implements UseCaseWithParams<
  ApplyDefaultTripShareInput,
  number
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: ApplyDefaultTripShareInput): Promise<number> {
    const trip = await this.trips.findById(params.tripId);

    if (!trip || params.targets.length === 0) {
      return 0;
    }

    const context = await buildContext(this.split, trip);

    if (
      !context.available ||
      !context.settings.enabled ||
      context.settings.defaultRule !== TripShareDefaultRule.EQUAL_ALL
    ) {
      return 0;
    }

    const existing = new Set(
      (await this.split.findShares(params.tripId)).map(
        (share) => `${share.target.kind}:${share.target.id}`,
      ),
    );
    const upserts = params.targets
      .filter((target) => !existing.has(`${target.kind}:${target.id}`))
      .map((target) => ({
        mode: TripShareMode.EQUAL,
        people: context.travelerIds.map((travelerId) => ({
          amount: null,
          travelerId,
          weight: null,
        })),
        state: TripShareState.SHARED,
        target,
      }));

    if (upserts.length > 0) {
      await this.split.writeShares(params.tripId, { deletes: [], upserts }, null);
    }

    return upserts.length;
  }
}
