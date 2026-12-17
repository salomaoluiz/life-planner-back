import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SetHomeDismissalInput, SetHomeDismissalSchema } from '@travel/application/dto/Trip';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { ITripRepository } from '@travel/domain/repository';
import { isMemberTraveler } from '@travel/domain/service/TravelMode';

// Spec 154 FR 16 and section 7: 404 for a trip the caller cannot read or does not travel on as a MEMBER, 422 on an
// archived family. A per-user display preference: nothing is recorded in the activity history.
export class SetHomeDismissalUseCase implements UseCaseWithParams<SetHomeDismissalInput, void> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: SetHomeDismissalInput): Promise<void> {
    const input = validate(SetHomeDismissalSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    requirePlanned(trip);
    if (!isMemberTraveler(trip, input.userId)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, trip);

    await this.trips.setHomeDismissed(trip.id, input.userId, input.dismissed ? new Date() : null);
  }
}
