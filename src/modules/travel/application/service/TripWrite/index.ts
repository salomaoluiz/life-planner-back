import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import {
  DEFAULT_TRIP_COLOR,
  DEFAULT_TRIP_ICON,
  TRIP_CURRENCIES,
  TripEstimateMode,
  TripStatus,
} from '@travel/domain/enum';
import { NewTripTraveler, TripWrite } from '@travel/domain/repository';
import { isCountryCode } from '@travel/domain/service/CountryCodes';
import {
  checkIdeaDuration,
  checkIdeaEstimate,
  checkIdeaNotes,
  checkIdeaWhen,
  checkStatusTransition,
  checkTravelers,
  checkTripDates,
  normalizeIdeaNotes,
  normalizeText,
  reconcileTravelers,
} from '@travel/domain/service/TripRules';

// What a write may set; every field is optional on update (the base trip fills the rest).
export interface TripFields {
  color?: string;
  currency?: null | string;
  destinations?: { countryCode: string; id?: string; name: string }[];
  durationDays?: null | number;
  endDate?: null | string;
  estimate?: { amount: number; mode: string } | null;
  icon?: string;
  iconCatalog?: string[];
  name?: string;
  notes?: null | string;
  startDate?: null | string;
  status?: TripStatus;
  travelers?: NewTripTraveler[];
  whenMonth?: null | number;
  whenYear?: null | number;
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

  const statusRefusal = checkStatusTransition(base?.status, fields.status, base === undefined);

  if (statusRefusal) {
    throw tripRefusal(statusRefusal, 'This status cannot be set');
  }

  const status = fields.status ?? base?.status ?? TripStatus.PLANNING;
  const isIdea = status === TripStatus.IDEA;

  assertCurrency(fields.currency);
  assertIcon(fields.icon, fields.iconCatalog);

  let startDate: null | string;
  let endDate: null | string;

  if (isIdea) {
    if (typeof fields.startDate === 'string' || typeof fields.endDate === 'string') {
      throw tripRefusal('TRIP_IDEA_DATES_NOT_ALLOWED', 'An idea cannot have start or end dates');
    }
    startDate = null;
    endDate = null;
  } else {
    startDate = fields.startDate === undefined ? (base?.startDate ?? null) : fields.startDate;
    endDate = fields.endDate === undefined ? (base?.endDate ?? null) : fields.endDate;

    if (startDate === null || endDate === null) {
      throw tripRefusal('TRIP_DATES_REQUIRED', 'The trip dates are required');
    }

    const datesRefusal = checkTripDates(startDate, endDate);

    if (datesRefusal) {
      throw tripRefusal(datesRefusal, 'The trip dates are not valid');
    }
  }

  const hasIdeaField =
    fields.whenYear !== undefined ||
    fields.whenMonth !== undefined ||
    fields.durationDays !== undefined;
  let whenYear: null | number;
  let whenMonth: null | number;
  let durationDays: null | number;

  if (!isIdea) {
    if (hasIdeaField) {
      throw tripRefusal(
        'TRIP_IDEA_FIELDS_NOT_ALLOWED',
        'When and duration are only accepted on an idea',
      );
    }
    whenYear = base?.whenYear ?? null;
    whenMonth = base?.whenMonth ?? null;
    durationDays = base?.durationDays ?? null;
  } else {
    whenYear = fields.whenYear === undefined ? (base?.whenYear ?? null) : fields.whenYear;
    whenMonth = fields.whenMonth === undefined ? (base?.whenMonth ?? null) : fields.whenMonth;
    durationDays =
      fields.durationDays === undefined ? (base?.durationDays ?? null) : fields.durationDays;

    const whenRefusal = checkIdeaWhen(whenYear, whenMonth);

    if (whenRefusal) {
      throw tripRefusal(whenRefusal, 'The idea forecast is not valid');
    }

    const durationRefusal = checkIdeaDuration(durationDays);

    if (durationRefusal) {
      throw tripRefusal(durationRefusal, 'The idea duration is not valid');
    }
  }

  let estimateMode: null | TripEstimateMode;
  let estimateAmount: null | number;

  if (fields.estimate === undefined) {
    estimateMode = base?.estimateMode ?? null;
    estimateAmount = base?.estimateAmount ?? null;
  } else if (fields.estimate === null) {
    estimateMode = null;
    estimateAmount = null;
  } else {
    const estimateRefusal = checkIdeaEstimate(fields.estimate);

    if (estimateRefusal) {
      throw tripRefusal(estimateRefusal, 'The estimated cost is not valid');
    }
    estimateMode = fields.estimate.mode as TripEstimateMode;
    estimateAmount = fields.estimate.amount;
  }

  let notes: null | string;

  if (fields.notes === undefined) {
    notes = base?.notes ?? null;
  } else {
    const notesRefusal = checkIdeaNotes(fields.notes);

    if (notesRefusal) {
      throw tripRefusal(notesRefusal, 'The note is too long');
    }
    notes = normalizeIdeaNotes(fields.notes);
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
    durationDays,
    endDate,
    estimateAmount,
    estimateMode,
    icon: fields.icon ?? base?.icon ?? DEFAULT_TRIP_ICON,
    name: normalizeText(fields.name ?? (base?.name as string)),
    notes,
    owner: owner.owner,
    ownerId: owner.ownerId,
    startDate,
    status,
    travelers,
    whenMonth,
    whenYear,
  };
}
