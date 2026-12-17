import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripBookingsInput, GetTripBookingsSchema } from '@travel/application/dto/Booking';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { BOOKING_NEXT_PREVIEW } from '@travel/domain/enum';
import { ITripBookingRepository, ITripRepository } from '@travel/domain/repository';
import { previewBookings, sortBookings } from '@travel/domain/service/BookingOrder';

export interface TripBookingsResult {
  // Every booking of the trip, sorted by FR 21 (the filters only cut `items`).
  all: TripBookingEntity[];
  canWrite: boolean;
  items: TripBookingEntity[];
  // Summary only: the cards of FR 20.
  preview: TripBookingEntity[];
  trip: TripEntity;
}

// Spec 151 FR 20, 21: one read of the trip and one of its bookings (with traveler ids).
export class GetTripBookingsUseCase implements UseCaseWithParams<
  GetTripBookingsInput,
  TripBookingsResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
  ) {}

  async execute(params: GetTripBookingsInput): Promise<TripBookingsResult> {
    const input = validate(GetTripBookingsSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const all = sortBookings(await this.bookings.listByTrip(trip.id));
    const items = all.filter(
      (booking) =>
        (input.kind === undefined || booking.kind === input.kind) &&
        (input.status === undefined || booking.status === input.status),
    );

    return {
      all,
      canWrite: !isArchived(input.accessibleOwners, trip),
      items: input.summary ? [] : items,
      preview: input.summary
        ? previewBookings(all, trip.status, input.today, BOOKING_NEXT_PREVIEW)
        : [],
      trip,
    };
  }
}
