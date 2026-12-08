import { BadRequestException } from '@nestjs/common';

import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripBookingEntity, TripBookingWrite } from '@travel/domain/entity/TripBookingEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';
import {
  areBookingDatesValid,
  isBookingCurrencyValid,
  isHttpUrl,
  unusedFields,
} from '@travel/domain/service/BookingRules';

// The fields a create or edit sends; `undefined` keeps the current value, `null` clears an optional one.
export interface BookingFields {
  address?: null | string;
  confirmationCode?: null | string;
  destinationId?: null | string;
  end?: { date: string; time?: null | string } | null;
  flightNumber?: null | string;
  from?: null | string;
  notes?: null | string;
  payAtProperty?: boolean;
  phone?: null | string;
  start?: { date: string; time?: null | string };
  status?: TripBookingStatus;
  supplier?: null | string;
  title?: string;
  to?: null | string;
  total?: { amount: number; currency: string } | null;
  travelers?: { all: false; ids: string[] } | { all: true };
  url?: null | string;
}

function endOf(
  sent: BookingFields['end'],
  base: null | TripBookingEntity,
): { date: string; time?: null | string } | null {
  if (sent !== undefined) {
    return sent;
  }

  return base?.endDate ? { date: base.endDate, time: base.endTime } : null;
}
function pick<T>(sent: T | undefined, current: T): T {
  if (sent === undefined) {
    return current;
  }

  return sent;
}
function travelerIdsOf(travelers: BookingFields['travelers'], current: string[]): string[] {
  if (!travelers) {
    return current;
  }

  return travelers.all ? [] : travelers.ids;
}

// Spec 151 FR 2, 3, 5, 12: merges the sent fields over `base` (null on create) and checks every rule; 400 for fields
// a type does not use, 422 with the spec codes otherwise.
export function buildBookingWrite(
  kind: TripBookingKind,
  base: null | TripBookingEntity,
  fields: BookingFields,
  trip: TripEntity,
): TripBookingWrite {
  const start = fields.start ?? {
    date: base?.startDate ?? '',
    time: base?.startTime ?? null,
  };
  const end = endOf(fields.end, base);
  const write: TripBookingWrite = {
    address: pick(fields.address, base?.address ?? null),
    allTravelers: fields.travelers?.all ?? base?.allTravelers ?? true,
    confirmationCode: pick(fields.confirmationCode, base?.confirmationCode ?? null),
    currency: base?.currency ?? null,
    destinationId: pick(fields.destinationId, base?.destinationId ?? null),
    endDate: end?.date ?? null,
    endTime: end?.time ?? null,
    flightNumber: pick(fields.flightNumber, base?.flightNumber ?? null),
    fromPlace: pick(fields.from, base?.fromPlace ?? null),
    kind,
    notes: pick(fields.notes, base?.notes ?? null),
    payAtProperty: pick(fields.payAtProperty, base?.payAtProperty ?? false),
    phone: pick(fields.phone, base?.phone ?? null),
    startDate: start.date,
    startTime: start.time ?? null,
    status: pick(fields.status, base?.status ?? TripBookingStatus.CONFIRMED),
    supplier: pick(fields.supplier, base?.supplier ?? null),
    title: pick(fields.title, base?.title ?? ''),
    toPlace: pick(fields.to, base?.toPlace ?? null),
    totalAmount: base?.totalAmount ?? null,
    travelerIds: travelerIdsOf(fields.travelers, base?.travelerIds ?? []),
    url: pick(fields.url, base?.url ?? null),
  };

  if (fields.total !== undefined) {
    write.totalAmount = fields.total === null ? null : fields.total.amount;
    write.currency = fields.total === null ? null : fields.total.currency;
  }

  const unused = unusedFields(kind, write);

  if (unused.length > 0) {
    throw new BadRequestException(`Fields not used by ${kind}: ${unused.join(', ')}`);
  }
  if (write.endTime !== null && write.endDate === null) {
    throw tripRefusal('BOOKING_DATES_INVALID', 'The end time needs an end date');
  }
  if (!areBookingDatesValid(kind, write)) {
    throw tripRefusal('BOOKING_DATES_INVALID', 'The end must be after the start');
  }
  if (
    write.destinationId !== null &&
    !trip.destinations.some((d) => d.id === write.destinationId)
  ) {
    throw tripRefusal(
      'BOOKING_DESTINATION_INVALID',
      'The destination is not a destination of the trip',
    );
  }
  if (write.url !== null && !isHttpUrl(write.url)) {
    throw tripRefusal('BOOKING_URL_INVALID', 'The link must be an http or https URL');
  }
  if (write.currency !== null && !isBookingCurrencyValid(write.currency, trip.currency)) {
    throw tripRefusal('BOOKING_CURRENCY_INVALID', 'The currency must be BRL or the trip currency');
  }
  if (
    !write.allTravelers &&
    (write.travelerIds.length === 0 ||
      write.travelerIds.some((id) => !trip.travelers.some((traveler) => traveler.id === id)))
  ) {
    throw tripRefusal('BOOKING_TRAVELERS_INVALID', 'Pick at least one traveler of the trip');
  }

  return write;
}
