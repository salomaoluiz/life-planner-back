import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripBookingEvent, TripBookingKind, TripBookingStatus } from '@travel/domain/enum';
import { bookingEvents } from '@travel/domain/service/BookingEvents';

// Spec 157 FR 5: the fixed table of timed reminders (minutes before the local time of the event).
export const REMINDER_OFFSETS = {
  ACTIVITY_1H: 60,
  CAR_PICKUP_2H: 120,
  CAR_RETURN_2H: 120,
  CHECKIN_2H: 120,
  CHECKOUT_1H: 60,
  FLIGHT_24H: 1440,
  FLIGHT_3H: 180,
  TRANSPORT_1H: 60,
} as const;
export interface PlannedReminder {
  date: string;
  event: TripBookingEvent;
  offsetKey: ReminderOffsetKey;
  offsetMinutes: number;
  time: string;
}
export type ReminderOffsetKey = keyof typeof REMINDER_OFFSETS;
export interface SummaryEvent {
  date: string;
  event: TripBookingEvent;
  time: null | string;
}

type Source = Pick<
  TripBookingEntity,
  'endDate' | 'endTime' | 'kind' | 'startDate' | 'startTime' | 'status'
>;

function offsetsOf(kind: TripBookingKind, event: TripBookingEvent): ReminderOffsetKey[] {
  const start = event === TripBookingEvent.START;

  switch (kind) {
    case TripBookingKind.ACTIVITY:
      return start ? ['ACTIVITY_1H'] : [];
    case TripBookingKind.CAR_RENTAL:
      return [start ? 'CAR_PICKUP_2H' : 'CAR_RETURN_2H'];
    case TripBookingKind.FLIGHT:
      return start ? ['FLIGHT_24H', 'FLIGHT_3H'] : [];
    case TripBookingKind.LODGING:
      return [start ? 'CHECKIN_2H' : 'CHECKOUT_1H'];
    case TripBookingKind.TRANSPORT:
      return start ? ['TRANSPORT_1H'] : [];
    default:
      return [];
  }
}

// Only CONFIRMED bookings speak; an event without a time has no timed reminder (its summary line still exists).
export function plannedReminders(booking: Source): PlannedReminder[] {
  if (booking.status !== TripBookingStatus.CONFIRMED) {
    return [];
  }

  return bookingEvents(booking).flatMap((item) =>
    item.time === null
      ? []
      : offsetsOf(booking.kind, item.event).map((offsetKey) => ({
          date: item.date,
          event: item.event,
          offsetKey,
          offsetMinutes: REMINDER_OFFSETS[offsetKey],
          time: item.time as string,
        })),
  );
}

function addDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

// FR 5: the events a summary lists: the day itself, and the day before for a flight or transport departure.
export function summaryEvents(booking: Source, today: string): SummaryEvent[] {
  if (
    booking.status !== TripBookingStatus.CONFIRMED ||
    booking.kind === TripBookingKind.INSURANCE
  ) {
    return [];
  }

  const tomorrow = addDay(today);
  const early =
    booking.kind === TripBookingKind.FLIGHT || booking.kind === TripBookingKind.TRANSPORT;

  return bookingEvents(booking)
    .filter((item) => {
      const departure = early && item.event === TripBookingEvent.START;

      if (item.event === TripBookingEvent.END && early) {
        return false;
      }

      return item.date === today || (departure && item.date === tomorrow);
    })
    .map(({ date, event, time }) => ({ date, event, time }));
}
