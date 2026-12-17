import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  AssertBookingLinkableInput,
  AssertBookingLinkableSchema,
} from '@travel/application/dto/Booking';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { ITripBookingRepository, ITripRepository } from '@travel/domain/repository';

// Spec 151 FR 15 and section 7: the finance create routes accept `tripBookingId` together with `tripId`; `404
// BOOKING_NOT_FOUND` when the caller cannot read the booking, `422 BOOKING_TRIP_MISMATCH` when it is of another trip,
// `422` for a write on an archived family.
export class AssertBookingLinkableUseCase implements UseCaseWithParams<
  AssertBookingLinkableInput,
  TripBookingEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
  ) {}

  async execute(params: AssertBookingLinkableInput): Promise<TripBookingEntity> {
    const input = validate(AssertBookingLinkableSchema, params);
    const booking = await this.bookings.findById(input.id);

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'Booking not found',
        statusCode: 404,
      });
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);

    if (booking.tripId !== input.tripId) {
      throw tripRefusal('BOOKING_TRIP_MISMATCH', 'The booking belongs to another trip');
    }

    return booking;
  }
}
