import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { TripStatus } from '@travel/domain/enum';
import { ITripClosingRepository } from '@travel/domain/repository';
import { shouldBeClosed } from '@travel/domain/service/TripClosing';

export interface SyncTripClosedInput {
  pendingTotal: number;
  status: TripStatus;
  tripId: string;
}

// Spec 163 FR 20: `closed_at` follows "DONE and nothing pending" through one conditional update; the caller counted the
// pending list for the trip as a whole (estimates of every owner).
export class SyncTripClosedUseCase implements UseCaseWithParams<SyncTripClosedInput, Date | null> {
  constructor(@Inject('ITripClosingRepository') private readonly closing: ITripClosingRepository) {}

  async execute(params: SyncTripClosedInput): Promise<Date | null> {
    return this.closing.syncClosedAt(
      params.tripId,
      shouldBeClosed({ pendingTotal: params.pendingTotal, status: params.status }),
    );
  }
}
