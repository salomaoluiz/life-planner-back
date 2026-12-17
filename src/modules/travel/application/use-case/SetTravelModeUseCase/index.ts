import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SetTravelModeInput, SetTravelModeSchema } from '@travel/application/dto/Trip';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripStatus } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { isMemberTraveler } from '@travel/domain/service/TravelMode';

// Spec 145 FR 2, 8 and section 7: 404 for a trip the caller cannot read, 403 when they do not travel as a member,
// 422 TRIP_NOT_IN_PROGRESS, 422 on an archived family. Nothing is recorded (a personal preference).
export class SetTravelModeUseCase implements UseCaseWithParams<SetTravelModeInput, void> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: SetTravelModeInput): Promise<void> {
    const input = validate(SetTravelModeSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    if (!isMemberTraveler(trip, input.userId)) {
      throw new ForbiddenException('Only a traveler of the trip can change the travel mode');
    }

    ensureOwnerWritable(input.accessibleOwners, trip);

    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw tripRefusal(
        'TRIP_NOT_IN_PROGRESS',
        'The travel mode only exists while the trip is in progress',
      );
    }

    await this.trips.setTravelModeOff(trip.id, input.userId, !input.enabled);
  }
}
