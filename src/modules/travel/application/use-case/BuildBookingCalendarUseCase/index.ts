import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  BuildBookingCalendarInput,
  BuildBookingCalendarSchema,
} from '@travel/application/dto/Calendar';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { ITripBookingRepository, ITripRepository } from '@travel/domain/repository';
import {
  buildBookingCalendarEvents,
  CalendarEvent,
} from '@travel/domain/service/TripCalendarEvents';

export interface BookingCalendarResult {
  booking: TripBookingEntity;
  events: CalendarEvent[];
}

// Spec 153 FR 16: only the events of one booking; an insurance or a cancelled booking has none (422).
export class BuildBookingCalendarUseCase implements UseCaseWithParams<
  BuildBookingCalendarInput,
  BookingCalendarResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
  ) {}

  async execute(params: BuildBookingCalendarInput): Promise<BookingCalendarResult> {
    const input = validate(BuildBookingCalendarSchema, params);
    const booking = await this.bookings.findById(input.bookingId);

    if (!booking) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );
    const events = buildBookingCalendarEvents({ booking, locale: input.locale, trip });

    if (events.length === 0) {
      throw tripRefusal('BOOKING_NOT_IN_CALENDAR', 'This booking has no calendar event');
    }

    return { booking, events };
  }
}
