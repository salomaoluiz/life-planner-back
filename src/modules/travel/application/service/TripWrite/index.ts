import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import {
  DEFAULT_TRIP_COLOR,
  DEFAULT_TRIP_ICON,
  TRIP_CURRENCIES,
  TripStatus,
} from '@travel/domain/enum';
import { NewTripTraveler, TripWrite } from '@travel/domain/repository';
import { isCountryCode } from '@travel/domain/service/CountryCodes';
import {
  checkTravelers,
  checkTripDates,
  normalizeText,
  reconcileTravelers,
} from '@travel/domain/service/TripRules';

// What a write may set; every field is optional on update (the base trip fills the rest).
export interface TripFields {
  color?: string;
  currency?: null | string;
  destinations?: { countryCode: string; id?: string; name: string }[];
  endDate?: string;
  icon?: string;
  iconCatalog?: string[];
  name?: string;
  startDate?: string;
  status?: TripStatus;
  travelers?: NewTripTraveler[];
}

const CREATE_STATUSES = [TripStatus.PLANNING, TripStatus.IN_PROGRESS, TripStatus.DONE];

// FR 4, 5: IDEA is reserved; a trip is created PLANNING, IN_PROGRESS or DONE; an update may also CANCEL.
function assertStatus(status: TripStatus | undefined, isCreate: boolean): void {
  if (status === undefined) {
    return;
  }

  const allowed = isCreate ? CREATE_STATUSES : [...CREATE_STATUSES, TripStatus.CANCELLED];

  if (!allowed.includes(status)) {
    throw tripRefusal('TRIP_STATUS_NOT_ALLOWED', 'This status cannot be set');
  }
}

// FR 12: BRL (or none) means "no destination currency".
function assertCurrency(currency: null | string | undefined): void {
  if (
    currency !== undefined &&
    currency !== null &&
    !(TRIP_CURRENCIES as readonly string[]).includes(currency)
  ) {
    throw tripRefusal('CURRENCY_NOT_SUPPORTED', 'Currency not supported for a destination');
  }
}

// FR 1: an icon outside the shared catalog is refused (the API passes the catalog names when an icon is sent).
function assertIcon(icon: string | undefined, iconCatalog: string[] | undefined): void {
  if (icon !== undefined && iconCatalog !== undefined && !iconCatalog.includes(icon)) {
    throw tripRefusal('ICON_NOT_FOUND', 'Icon not found');
  }
}
function toDestinations(destinations: { countryCode: string; id?: string; name: string }[]) {
  if (destinations.some((destination) => !isCountryCode(destination.countryCode))) {
    throw tripRefusal('COUNTRY_INVALID', 'Country not found');
  }

  return destinations.map((destination) => ({
    countryCode: destination.countryCode,
    ...(destination.id ? { id: destination.id } : {}),
    name: normalizeText(destination.name),
  }));
}

// Validates the merged state of a trip and returns what the repository writes. `base` is the stored trip on update.
export function buildTripWrite(params: {
  base?: TripEntity;
  fields: TripFields;
  memberIds: string[];
  owner: Pick<TripWrite, 'owner' | 'ownerId'>;
}): TripWrite {
  const { base, fields, memberIds, owner } = params;

  assertStatus(fields.status, base === undefined);
  assertCurrency(fields.currency);
  assertIcon(fields.icon, fields.iconCatalog);

  const startDate = (fields.startDate ?? base?.startDate) as string;
  const endDate = (fields.endDate ?? base?.endDate) as string;
  const datesRefusal = checkTripDates(startDate, endDate);

  if (datesRefusal) {
    throw tripRefusal(datesRefusal, 'The trip dates are not valid');
  }

  const destinations = toDestinations(
    fields.destinations ??
      (base?.destinations as { countryCode: string; id?: string; name: string }[]),
  );
  let travelers: NewTripTraveler[];

  if (fields.travelers === undefined) {
    travelers = (base?.travelers ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      ...(row.userId ? { userId: row.userId } : { name: row.name }),
    }));
  } else {
    const incoming = fields.travelers.map((traveler) =>
      'name' in traveler ? { ...traveler, name: normalizeText(traveler.name as string) } : traveler,
    );
    const refusal = checkTravelers(incoming, memberIds);

    if (refusal) {
      throw tripRefusal(refusal, 'The travelers are not valid');
    }

    travelers = reconcileTravelers(base?.travelers ?? [], incoming);
  }

  return {
    color: fields.color ?? base?.color ?? DEFAULT_TRIP_COLOR,
    currency: fields.currency === undefined ? (base?.currency ?? null) : fields.currency,
    destinations,
    endDate,
    icon: fields.icon ?? base?.icon ?? DEFAULT_TRIP_ICON,
    name: normalizeText(fields.name ?? (base?.name as string)),
    owner: owner.owner,
    ownerId: owner.ownerId,
    startDate,
    status: fields.status ?? base?.status ?? TripStatus.PLANNING,
    travelers,
  };
}
