import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { isPlannedTrip, PlannedTrip, TripEntity } from '@travel/domain/entity/TripEntity';
import { TripItineraryDayEntity } from '@travel/domain/entity/TripItineraryDayEntity';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import {
  TripBookingKind,
  TripBookingStatus,
  TripItineraryItemKind,
  TripStatus,
} from '@travel/domain/enum';
import { dayNumber, shiftDate } from '@travel/domain/service/ItineraryDays';
import { mapsUrlForPlace } from '@travel/domain/service/MapsUrl';
import {
  CalendarLabels,
  calendarLabels,
  CalendarLocale,
  formatCalendarDay,
} from '@travel/domain/service/TripCalendarLabels';

export const EVENT_SHORT_MINUTES = 30;
export const EVENT_DEFAULT_MINUTES = 60;
export const DEFAULT_FEED_MAX_EVENTS = 1000;

// Spec 153: the same shape the `@shared/infra/ical` serializer takes. `end` is exclusive for an all-day event.
export interface BookingCalendarInput {
  booking: TripBookingEntity;
  locale: CalendarLocale;
  trip: TripEntity;
}
export interface CalendarEvent {
  description?: string;
  end: CalendarMoment;
  lastModified?: Date;
  location?: string;
  start: CalendarMoment;
  status?: 'CANCELLED' | 'CONFIRMED' | 'TENTATIVE';
  summary: string;
  uid: string;
  url?: string;
}
export interface CalendarMoment {
  date: string;
  time?: null | string;
}
export interface CalendarOptions {
  includeItinerary: boolean;
  includeTrip: boolean;
}
export interface TripCalendarInput {
  bookings: TripBookingEntity[];
  categories: TripPlaceCategoryEntity[];
  days: TripItineraryDayEntity[];
  items: TripItineraryItemEntity[];
  locale: CalendarLocale;
  maxEvents?: number;
  options: CalendarOptions;
  places: TripPlaceEntity[];
  trip: TripEntity;
}

interface Context {
  labels: CalendarLabels;
  locale: CalendarLocale;
  trip: PlannedTrip;
}

function compact(lines: (null | string | undefined)[]): string[] {
  return lines.filter((line): line is string => !!line);
}
function footer(ctx: Context): string[] {
  return ['', `Life Planner · ${ctx.trip.name}`];
}
function lastOfDay(moment: CalendarMoment): string {
  return `${moment.date}T${moment.time ?? '00:00'}`;
}
function plusMinutes(moment: { date: string; time: string }, minutes: number) {
  const parsed = new Date(`${moment.date}T${moment.time}:00Z`);
  const next = new Date(parsed.getTime() + minutes * 60_000).toISOString();

  return { date: next.slice(0, 10), time: next.slice(11, 16) };
}

// region Bookings

function bookingBase(booking: TripBookingEntity) {
  const route =
    booking.fromPlace && booking.toPlace ? `${booking.fromPlace} → ${booking.toPlace}` : undefined;
  const location = booking.address ?? route;

  return {
    lastModified: booking.updatedAt,
    ...(location ? { location } : {}),
    status:
      booking.status === TripBookingStatus.TO_BOOK
        ? ('TENTATIVE' as const)
        : ('CONFIRMED' as const),
    ...(booking.url ? { url: booking.url } : {}),
  };
}
function bookingDescription(booking: TripBookingEntity, ctx: Context, extra: string[]): string {
  return [
    ...compact([
      booking.confirmationCode ? `${ctx.labels.code}${booking.confirmationCode}` : null,
      booking.supplier ? `${ctx.labels.supplier}${booking.supplier}` : null,
      booking.flightNumber ? `${ctx.labels.flight}${booking.flightNumber}` : null,
      ...extra,
      booking.phone ? `${ctx.labels.phone}${booking.phone}` : null,
      travelersLine(booking, ctx),
      booking.notes ? `${ctx.labels.note}${booking.notes}` : null,
    ]),
    ...footer(ctx),
  ].join('\n');
}
function bookingTitle(booking: TripBookingEntity, ctx: Context): string {
  const route =
    booking.fromPlace && booking.toPlace ? `${booking.fromPlace} → ${booking.toPlace}` : null;
  const prefix = booking.status === TripBookingStatus.TO_BOOK ? ctx.labels.toBook : '';

  switch (booking.kind) {
    case TripBookingKind.FLIGHT:
      return `${prefix}✈ ${route ?? booking.title}${booking.flightNumber ? ` · ${booking.flightNumber}` : ''}`;
    case TripBookingKind.TRANSPORT:
      return `${prefix}${route ?? booking.title}`;
    default:
      return `${prefix}${booking.title}`;
  }
}
function shortEvent(
  booking: TripBookingEntity,
  ctx: Context,
  where: { date: string; label: string; suffix: 'end' | 'start'; time: null | string },
  extra: string[],
): CalendarEvent {
  const prefix = booking.status === TripBookingStatus.TO_BOOK ? ctx.labels.toBook : '';
  const span = where.time
    ? {
        end: plusMinutes({ date: where.date, time: where.time }, EVENT_SHORT_MINUTES),
        start: { date: where.date, time: where.time },
      }
    : { end: { date: shiftDate(where.date, 1) }, start: { date: where.date } };

  return {
    ...bookingBase(booking),
    ...span,
    description: bookingDescription(booking, ctx, extra),
    summary: `${prefix}${where.label} · ${booking.title}`,
    uid: `booking-${booking.id}-${where.suffix}@life-planner`,
  };
}
function singleEvent(booking: TripBookingEntity, ctx: Context): CalendarEvent {
  const startMoment = { date: booking.startDate, time: booking.startTime };
  const uid = `booking-${booking.id}@life-planner`;
  const summary = bookingTitle(booking, ctx);

  if (!booking.startTime) {
    const last =
      booking.endDate && booking.endDate > booking.startDate ? booking.endDate : booking.startDate;

    return {
      ...bookingBase(booking),
      description: bookingDescription(booking, ctx, []),
      end: { date: shiftDate(last, 1) },
      start: { date: booking.startDate },
      summary,
      uid,
    };
  }

  const start = { date: booking.startDate, time: booking.startTime };
  const given =
    booking.endDate && booking.endTime ? { date: booking.endDate, time: booking.endTime } : null;
  const end =
    given && lastOfDay(given) > lastOfDay(startMoment)
      ? given
      : plusMinutes(start, EVENT_DEFAULT_MINUTES);
  const arrival =
    booking.endDate && !booking.endTime
      ? [`${ctx.labels.arrival}${formatCalendarDay(booking.endDate, null, ctx.locale)}`]
      : [];

  return {
    ...bookingBase(booking),
    description: bookingDescription(booking, ctx, arrival),
    end,
    start,
    summary,
    uid,
  };
}
function travelersLine(booking: TripBookingEntity, ctx: Context): null | string {
  if (booking.allTravelers) {
    return `${ctx.labels.travelers}${ctx.labels.allTravelers}`;
  }

  const names = booking.travelerIds
    .map((id) => ctx.trip.travelers.find((traveler) => traveler.id === id)?.name)
    .filter((name): name is string => !!name);

  return names.length ? `${ctx.labels.travelers}${names.join(', ')}` : null;
}
function twoEvents(
  booking: TripBookingEntity,
  ctx: Context,
  labels: { end: string; start: string },
): CalendarEvent[] {
  const other = booking.endDate
    ? [`${labels.end}: ${formatCalendarDay(booking.endDate, booking.endTime, ctx.locale)}`]
    : [];
  const first = shortEvent(
    booking,
    ctx,
    { date: booking.startDate, label: labels.start, suffix: 'start', time: booking.startTime },
    other,
  );

  return booking.endDate
    ? [
        first,
        shortEvent(
          booking,
          ctx,
          { date: booking.endDate, label: labels.end, suffix: 'end', time: booking.endTime },
          [],
        ),
      ]
    : [first];
}

// FR 2, 4, 8: INSURANCE and CANCELLED bookings have no event.
function bookingCalendarEvents(booking: TripBookingEntity, ctx: Context): CalendarEvent[] {
  if (
    booking.kind === TripBookingKind.INSURANCE ||
    booking.status === TripBookingStatus.CANCELLED
  ) {
    return [];
  }

  switch (booking.kind) {
    case TripBookingKind.CAR_RENTAL:
      return twoEvents(booking, ctx, { end: ctx.labels.return, start: ctx.labels.pickUp });
    case TripBookingKind.LODGING:
      return twoEvents(booking, ctx, { end: ctx.labels.checkOut, start: ctx.labels.checkIn });
    default:
      return [singleEvent(booking, ctx)];
  }
}

// endregion Bookings

// region Itinerary

function itineraryEvents(input: TripCalendarInput, ctx: Context): CalendarEvent[] {
  const trip = ctx.trip;
  const placeById = new Map(input.places.map((place) => [place.id, place]));
  const categoryById = new Map(input.categories.map((category) => [category.id, category]));
  const settings = new Map(input.days.map((day) => [day.date, day]));
  function destinationName(id: null | string) {
    return trip.destinations.find((destination) => destination.id === id)?.name;
  }
  const items = input.items
    .filter(
      (item) =>
        item.kind !== TripItineraryItemKind.BOOKING &&
        item.day >= trip.startDate &&
        item.day <= trip.endDate,
    )
    .sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position);
  const events: CalendarEvent[] = [];

  function name(item: TripItineraryItemEntity): string {
    return (item.placeId ? placeById.get(item.placeId)?.name : item.title) ?? '';
  }

  function timed(item: { startTime: string } & TripItineraryItemEntity): CalendarEvent {
    const place = item.placeId ? placeById.get(item.placeId) : undefined;
    const destination = destinationName(
      place?.destinationId ?? settings.get(item.day)?.destinationId ?? null,
    );
    const start = { date: item.day, time: item.startTime };
    const end =
      item.endTime && item.endTime > item.startTime
        ? { date: item.day, time: item.endTime }
        : plusMinutes(start, EVENT_DEFAULT_MINUTES);
    const category = place?.categoryId ? categoryById.get(place.categoryId) : undefined;
    const notes = compact([item.notes, place?.notes]);
    const location = place
      ? (place.address ?? compact([place.name, destination]).join(', '))
      : undefined;

    return {
      description: [
        ...compact([
          category?.name,
          place ? ctx.labels.priority[place.priority] : null,
          place?.openingHours,
          ...notes.map((note) => `${ctx.labels.note}${note}`),
        ]),
        ...footer(ctx),
      ].join('\n'),
      end,
      lastModified: item.updatedAt,
      ...(location ? { location } : {}),
      start,
      summary: name(item) || ctx.labels.note.trim(),
      uid: `itinerary-${item.id}@life-planner`,
      ...(place ? { url: mapsUrlForPlace(place, destination ? { destination } : {}) } : {}),
    };
  }

  for (const item of items) {
    if (item.startTime) {
      events.push(timed({ ...item, startTime: item.startTime }));
    }
  }

  const untimedByDay = new Map<string, TripItineraryItemEntity[]>();

  items
    .filter((item) => !item.startTime)
    .forEach((item) => untimedByDay.set(item.day, [...(untimedByDay.get(item.day) ?? []), item]));

  for (const [date, list] of untimedByDay) {
    const setting = settings.get(date);
    const city = destinationName(setting?.destinationId ?? null);
    const summary = [ctx.labels.itineraryDay(dayNumber(trip.startDate, date)), city, setting?.title]
      .filter((part): part is string => !!part)
      .join(' · ');

    events.push({
      description: list
        .map((item) =>
          item.placeId ? `• ${name(item)}` : `• ${ctx.labels.note}${item.title ?? ''}`,
        )
        .join('\n'),
      end: { date: shiftDate(date, 1) },
      start: { date },
      summary,
      uid: `itinerary-day-${trip.id}-${date}@life-planner`,
    });
  }

  return events;
}

// endregion Itinerary

function sortKey(event: CalendarEvent): string {
  // All-day events come first on their date.
  return `${event.start.date}T${event.start.time ?? '00:00'}${event.start.time ? '1' : '0'}${event.uid}`;
}
function tripEvent(ctx: Context): CalendarEvent {
  const { trip } = ctx;
  const cancelled = trip.status === TripStatus.CANCELLED;
  const where = trip.destinations.map((destination) => destination.name).join(', ');

  return {
    description: `${ctx.labels.trip} · ${where} · Life Planner`,
    end: { date: shiftDate(trip.endDate, 1) },
    start: { date: trip.startDate },
    status: cancelled ? 'CANCELLED' : 'CONFIRMED',
    summary: `${cancelled ? ctx.labels.cancelled : ''}${trip.name}`,
    uid: `trip-${trip.id}@life-planner`,
  };
}

// Spec 153 FR 1–8: the events of a trip calendar, sorted by date and time and cut to `maxEvents`.
export function buildTripCalendarEvents(input: TripCalendarInput): CalendarEvent[] {
  if (!isPlannedTrip(input.trip)) {
    return [];
  }
  const ctx: Context = {
    labels: calendarLabels(input.locale),
    locale: input.locale,
    trip: input.trip,
  };

  if (input.trip.status === TripStatus.CANCELLED) {
    return [tripEvent(ctx)];
  }

  const events = [
    ...input.bookings.flatMap((booking) => bookingCalendarEvents(booking, ctx)),
    ...(input.options.includeItinerary ? itineraryEvents(input, ctx) : []),
    ...(input.options.includeTrip ? [tripEvent(ctx)] : []),
  ].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

  return events.slice(0, input.maxEvents ?? DEFAULT_FEED_MAX_EVENTS);
}
export function countTripCalendarEvents(input: TripCalendarInput): number {
  return buildTripCalendarEvents(input).length;
}
// FR 16: only the events of one booking (none for an insurance or a cancelled booking).
export function buildBookingCalendarEvents(input: BookingCalendarInput): CalendarEvent[] {
  if (!isPlannedTrip(input.trip)) {
    return [];
  }

  return bookingCalendarEvents(input.booking, {
    labels: calendarLabels(input.locale),
    locale: input.locale,
    trip: input.trip,
  });
}
