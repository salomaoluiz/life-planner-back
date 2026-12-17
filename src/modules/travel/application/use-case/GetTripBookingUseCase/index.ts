import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripBookingInput, GetTripBookingSchema } from '@travel/application/dto/Booking';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripBookingRepository, ITripRepository } from '@travel/domain/repository';

export interface TripBookingResult {
  booking: TripBookingEntity;
  canWrite: boolean;
  trip: TripEntity;
}

// Spec 151 section 4: whoever reads the trip reads its bookings (404 otherwise).
export class GetTripBookingUseCase implements UseCaseWithParams<
  GetTripBookingInput,
  TripBookingResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
  ) {}

  async execute(params: GetTripBookingInput): Promise<TripBookingResult> {
    const input = validate(GetTripBookingSchema, params);
    const booking = await this.bookings.findById(input.id);

    if (!booking) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );

    return { booking, canWrite: !isArchived(input.accessibleOwners, trip), trip };
  }
}
