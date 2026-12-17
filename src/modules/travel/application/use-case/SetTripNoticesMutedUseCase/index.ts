import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SetTripNoticesMutedInput,
  SetTripNoticesMutedSchema,
} from '@travel/application/dto/Notice';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { ITripNoticeRepository, ITripRepository } from '@travel/domain/repository';

// Spec 157 FR 20-21: the per-traveler mute. 404 for a trip the caller cannot read or does not travel on as a member, 422 on an
// archived family. A cancelled trip stays writable (harmless, the switch survives a reactivation). Nothing is recorded (FR 25).
export class SetTripNoticesMutedUseCase implements UseCaseWithParams<
  SetTripNoticesMutedInput,
  void
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripNoticeRepository') private readonly notices: ITripNoticeRepository,
  ) {}

  async execute(params: SetTripNoticesMutedInput): Promise<void> {
    const input = validate(SetTripNoticesMutedSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    if ((await this.notices.isMuted(trip.id, input.userId)) === null) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, trip);
    await this.notices.setMuted(trip.id, input.userId, input.muted);
  }
}
