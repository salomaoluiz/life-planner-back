import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { MAX_BOOKING_LINKS, MAX_BOOKINGS_PER_TRIP, TripBookingKind } from '@travel/domain/enum';

type DateFields = Pick<TripBookingEntity, 'endDate' | 'endTime' | 'startDate' | 'startTime'>;

const PLACE_KINDS = [TripBookingKind.FLIGHT, TripBookingKind.TRANSPORT, TripBookingKind.CAR_RENTAL];
const END_REQUIRED = [
  TripBookingKind.LODGING,
  TripBookingKind.CAR_RENTAL,
  TripBookingKind.INSURANCE,
];

// FR 3: the fields a type does not use, among those that were sent with a value (rejected with 400).
export function unusedFields(
  kind: TripBookingKind,
  fields: Partial<
    Pick<
      TripBookingEntity,
      'endDate' | 'endTime' | 'flightNumber' | 'fromPlace' | 'startTime' | 'toPlace'
    >
  >,
): string[] {
  const unused: string[] = [];
  function sent(value: null | string | undefined): boolean {
    return value !== null && value !== undefined;
  }

  if (sent(fields.flightNumber) && kind !== TripBookingKind.FLIGHT) {
    unused.push('flightNumber');
  }
  if ((sent(fields.fromPlace) || sent(fields.toPlace)) && !PLACE_KINDS.includes(kind)) {
    unused.push(sent(fields.fromPlace) ? 'from' : 'to');
  }
  if (kind === TripBookingKind.ACTIVITY && (sent(fields.endDate) || sent(fields.endTime))) {
    unused.push('end');
  }
  if (kind === TripBookingKind.INSURANCE && (sent(fields.startTime) || sent(fields.endTime))) {
    unused.push('time');
  }

  return unused;
}

// FR 3: `end_date > start_date`, or the same date with both times and a later end, or the same date with a missing
// time; `end_time` needs `end_date`; LODGING, CAR_RENTAL and INSURANCE need an end.
export function areBookingDatesValid(kind: TripBookingKind, dates: DateFields): boolean {
  if (dates.endDate === null) {
    return dates.endTime === null && !isBookingEndRequired(kind);
  }
  if (dates.endDate > dates.startDate) {
    return true;
  }
  if (dates.endDate < dates.startDate) {
    return false;
  }

  return dates.startTime === null || dates.endTime === null || dates.endTime > dates.startTime;
}
export function isBookingEndRequired(kind: TripBookingKind): boolean {
  return END_REQUIRED.includes(kind);
}

// FR 2: `http(s)` URL.
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

// FR 12: the booking currency is BRL or the trip currency.
export function isBookingCurrencyValid(currency: string, tripCurrency: null | string): boolean {
  return currency === 'BRL' || currency === tripCurrency;
}
export function isBookingLinkLimitReached(count: number): boolean {
  return count >= MAX_BOOKING_LINKS;
}
export function isBookingTripFull(count: number): boolean {
  return count >= MAX_BOOKINGS_PER_TRIP;
}

// FR 2: what the form suggests as title. Flights "GRU → LIS · TP 88", transport "A → B", others the supplier.
export function suggestTitle(
  booking: Pick<TripBookingEntity, 'flightNumber' | 'fromPlace' | 'kind' | 'supplier' | 'toPlace'>,
): string {
  const route =
    booking.fromPlace && booking.toPlace ? `${booking.fromPlace} → ${booking.toPlace}` : '';

  if (booking.kind === TripBookingKind.FLIGHT) {
    return [route, booking.flightNumber].filter(Boolean).join(' · ');
  }
  if (booking.kind === TripBookingKind.TRANSPORT && route) {
    return route;
  }

  return booking.supplier ?? '';
}

// FR 4: "+ Return" prefill of the next flight leg. Start date is the trip end; no times; no destination.
export function returnLegOf(
  flight: Pick<
    TripBookingEntity,
    'allTravelers' | 'confirmationCode' | 'fromPlace' | 'supplier' | 'toPlace' | 'travelerIds'
  >,
  tripEnd: string,
): {
  allTravelers: boolean;
  confirmationCode: null | string;
  fromPlace: null | string;
  startDate: string;
  supplier: null | string;
  toPlace: null | string;
  travelerIds: string[];
} {
  return {
    allTravelers: flight.allTravelers,
    confirmationCode: flight.confirmationCode,
    fromPlace: flight.toPlace,
    startDate: tripEnd,
    supplier: flight.supplier,
    toPlace: flight.fromPlace,
    travelerIds: flight.travelerIds,
  };
}
