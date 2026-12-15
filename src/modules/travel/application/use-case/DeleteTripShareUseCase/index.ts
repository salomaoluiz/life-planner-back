import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitFinanceInput, SplitWriteInput } from '@travel/application/dto/Split';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import { orphanRefs } from '@travel/application/service/TripSplitContext/shares';
import { ShareTargetRef } from '@travel/domain/entity/TripSplitEntity';
import { TripShareTargetKind } from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface DeleteTripShareInput extends SplitFinanceInput, SplitWriteInput {
  target: ShareTargetRef;
}

// Spec 159 section 7: the target goes back to "without split". A guest expense is deleted instead.
export class DeleteTripShareUseCase implements UseCaseWithParams<DeleteTripShareInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: DeleteTripShareInput): Promise<void> {
    await loadWritableSplitContext(this.trips, this.split, params.accessibleOwners, params.tripId);

    if (params.target.kind === TripShareTargetKind.GUEST_EXPENSE) {
      throw tripRefusal(
        'SHARE_TARGET_NOT_ALLOWED',
        'Delete the expense paid by someone else instead',
      );
    }

    await this.split.pruneShares(params.tripId, orphanRefs(params));
    await this.split.writeShares(
      params.tripId,
      { deletes: [params.target], upserts: [] },
      params.userId,
    );
  }
}
