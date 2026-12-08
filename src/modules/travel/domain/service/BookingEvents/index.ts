import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import {
  TripBookingEvent,
  TripBookingEventLabel,
  TripBookingKind,
  TripBookingStatus,
} from '@travel/domain/enum';

export interface BookingEventItem {
  date: string;
  event: TripBookingEvent;
  label: TripBookingEventLabel;
  time: null | string;
}

type EventSource = Pick<
  TripBookingEntity,
  'endDate' | 'endTime' | 'kind' | 'startDate' | 'startTime'
>;

// Spec 151 FR 17: the events of a booking, inside the trip or not. INSURANCE has none; FLIGHT, TRANSPORT and OTHER
// have an END only when it falls on another day; LODGING and CAR_RENTAL always have both.
export function bookingEvents(booking: EventSource): BookingEventItem[] {
  function start(label: TripBookingEventLabel): BookingEventItem {
    return {
      date: booking.startDate,
      event: TripBookingEvent.START,
      label,
      time: booking.startTime,
    };
  }
  function end(label: TripBookingEventLabel): BookingEventItem[] {
    if (booking.endDate === null) {
      return [];
    }

    return [{ date: booking.endDate, event: TripBookingEvent.END, label, time: booking.endTime }];
  }
  function endIfOtherDay(label: TripBookingEventLabel): BookingEventItem[] {
    return booking.endDate !== null && booking.endDate !== booking.startDate ? end(label) : [];
  }

  switch (booking.kind) {
    case TripBookingKind.ACTIVITY:
      return [start(TripBookingEventLabel.START)];
    case TripBookingKind.CAR_RENTAL:
      return [start(TripBookingEventLabel.PICK_UP), ...end(TripBookingEventLabel.RETURN)];
    case TripBookingKind.FLIGHT:
    case TripBookingKind.TRANSPORT:
      return [
        start(TripBookingEventLabel.DEPARTURE),
        ...endIfOtherDay(TripBookingEventLabel.ARRIVAL),
      ];
    case TripBookingKind.INSURANCE:
      return [];
    case TripBookingKind.LODGING:
      return [start(TripBookingEventLabel.CHECK_IN), ...end(TripBookingEventLabel.CHECK_OUT)];
    default:
      return [start(TripBookingEventLabel.START), ...endIfOtherDay(TripBookingEventLabel.END)];
  }
}
export function isInsideTrip(day: string, tripStart: string, tripEnd: string): boolean {
  return day >= tripStart && day <= tripEnd;
}

// FR 17: an event becomes an itinerary item only when inside the trip dates and the booking is not cancelled.
export function itineraryEvents(
  booking: { status: TripBookingStatus } & EventSource,
  tripStart: string,
  tripEnd: string,
): BookingEventItem[] {
  if (booking.status === TripBookingStatus.CANCELLED) {
    return [];
  }

  return bookingEvents(booking).filter((event) => isInsideTrip(event.date, tripStart, tripEnd));
}

// FR 10: "Outside the trip dates" when no part of the booking is inside (the whole span, not only the events).
export function isOutsideTrip(
  booking: Pick<TripBookingEntity, 'endDate' | 'startDate'>,
  tripStart: string,
  tripEnd: string,
): boolean {
  const last = booking.endDate ?? booking.startDate;

  return booking.startDate > tripEnd || last < tripStart;
}

// FR 17 `nextBooking`: the first event (not cancelled) strictly after `today`, by date then time (untimed last).
export function nextBookingEvent(
  bookings: ({ id: string; status: TripBookingStatus } & EventSource)[],
  today: string,
): ({ bookingId: string } & BookingEventItem) | null {
  const all = bookings
    .filter((booking) => booking.status !== TripBookingStatus.CANCELLED)
    .flatMap((booking) =>
      bookingEvents(booking)
        .filter((event) => event.date > today)
        .map((event) => ({ ...event, bookingId: booking.id })),
    )
    .sort((a, b) =>
      a.date === b.date
        ? (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
        : a.date.localeCompare(b.date),
    );

  return all[0] ?? null;
}
