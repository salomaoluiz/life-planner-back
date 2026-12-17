import { TripEntity, TripTravelerEntity } from '@travel/domain/entity/TripEntity';
import {
  IDEA_DURATION_MAX,
  IDEA_DURATION_MIN,
  IDEA_ESTIMATE_MAX,
  IDEA_NOTES_MAX,
  IDEA_WHEN_MAX_YEAR,
  IDEA_WHEN_MIN_YEAR,
  MAX_TRIP_DAYS,
  TripEstimateMode,
  TripGroup,
  TripStatus,
  TripTravelerKind,
} from '@travel/domain/enum';
import { NewTripTraveler } from '@travel/domain/repository';
import { whenSortKey } from '@travel/domain/service/TripIdeaEstimate';

export const MIN_TRIP_DAY = '2000-01-01';
export const MAX_TRIP_DAY = '2100-12-31';
const DAY_MS = 86_400_000;

// FR 2: `null` when the dates are fine, else the refusal code.
export function checkTripDates(
  startDate: string,
  endDate: string,
): 'TRIP_DATES_INVALID' | 'TRIP_TOO_LONG' | null {
  const outOfRange = [startDate, endDate].some((day) => day < MIN_TRIP_DAY || day > MAX_TRIP_DAY);

  if (outOfRange || endDate < startDate) {
    return 'TRIP_DATES_INVALID';
  }

  return tripDurationDays(startDate, endDate) > MAX_TRIP_DAYS ? 'TRIP_TOO_LONG' : null;
}

// Days between the two ISO days (end minus start); a one-day trip is 0.
export function tripDurationDays(startDate: string, endDate: string): number {
  return Math.round((Date.parse(endDate) - Date.parse(startDate)) / DAY_MS);
}

// FR 14: guest names are unique per trip, ignoring case and accents.
export function guestNameKey(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

// FR 14: `null` when the travelers are fine, else the refusal code. `memberIds` are the users that may travel.
export function checkTravelers(
  travelers: NewTripTraveler[],
  memberIds: string[],
): 'TRAVELER_DUPLICATED' | 'TRAVELER_NOT_MEMBER' | 'TRAVELERS_REQUIRED' | null {
  if (travelers.length === 0) {
    return 'TRAVELERS_REQUIRED';
  }

  const users = new Set<string>();
  const guests = new Set<string>();

  for (const traveler of travelers) {
    if (traveler.kind === TripTravelerKind.MEMBER) {
      const userId = traveler.userId as string;

      if (!memberIds.includes(userId)) {
        return 'TRAVELER_NOT_MEMBER';
      }
      if (users.has(userId)) {
        return 'TRAVELER_DUPLICATED';
      }

      users.add(userId);
    } else {
      const key = guestNameKey(traveler.name as string);

      if (guests.has(key)) {
        return 'TRAVELER_DUPLICATED';
      }

      guests.add(key);
    }
  }

  return null;
}

// FR 18: a row keeps its id when the client sends it, or when it is the same member or the same guest name.
export function reconcileTravelers(
  existing: TripTravelerEntity[],
  incoming: NewTripTraveler[],
): NewTripTraveler[] {
  const used = new Set<string>();

  function claim(match: TripTravelerEntity | undefined): string | undefined {
    if (!match || used.has(match.id)) {
      return undefined;
    }

    used.add(match.id);

    return match.id;
  }

  // Explicit ids first, so a row without id never takes the id another row sends.
  const byId = incoming.map((traveler) =>
    traveler.id ? claim(existing.find((row) => row.id === traveler.id)) : undefined,
  );

  return incoming.map((traveler, index) => {
    const id = byId[index] ?? claim(sameRow(existing, traveler));

    return id ? { ...traveler, id } : { ...traveler, id: undefined };
  });
}

function sameRow(
  existing: TripTravelerEntity[],
  traveler: NewTripTraveler,
): TripTravelerEntity | undefined {
  if (traveler.kind === TripTravelerKind.MEMBER) {
    return existing.find((row) => row.userId !== null && row.userId === traveler.userId);
  }

  const key = guestNameKey(traveler.name as string);

  return existing.find(
    (row) => row.kind === TripTravelerKind.GUEST && guestNameKey(row.name) === key,
  );
}

// FR 4, 6: the trip `statusChangedAt` moves only when the status does.
export function statusChanged(current: Pick<TripEntity, 'status'>, next: TripEntity['status']) {
  return current.status !== next;
}

// Spec 164 section 5: idea fields and their validation codes (the message is localized by the client).
export function checkIdeaDuration(
  durationDays: null | number,
): 'TRIP_IDEA_DURATION_INVALID' | null {
  if (durationDays === null) {
    return null;
  }

  return Number.isInteger(durationDays) &&
    durationDays >= IDEA_DURATION_MIN &&
    durationDays <= IDEA_DURATION_MAX
    ? null
    : 'TRIP_IDEA_DURATION_INVALID';
}
export function checkIdeaEstimate(
  estimate: { amount: number; mode: string } | null,
): 'TRIP_ESTIMATE_INVALID' | null {
  if (estimate === null) {
    return null;
  }

  const validMode =
    estimate.mode === TripEstimateMode.TOTAL || estimate.mode === TripEstimateMode.PER_PERSON;

  return validMode &&
    Number.isInteger(estimate.amount) &&
    estimate.amount >= 1 &&
    estimate.amount <= IDEA_ESTIMATE_MAX
    ? null
    : 'TRIP_ESTIMATE_INVALID';
}
export function checkIdeaNotes(notes: null | string): 'TRIP_NOTES_TOO_LONG' | null {
  const normalized = normalizeIdeaNotes(notes);

  return normalized !== null && normalized.length > IDEA_NOTES_MAX ? 'TRIP_NOTES_TOO_LONG' : null;
}
export function checkIdeaWhen(
  whenYear: null | number,
  whenMonth: null | number,
): 'TRIP_IDEA_WHEN_INVALID' | null {
  if (whenYear === null) {
    return whenMonth === null ? null : 'TRIP_IDEA_WHEN_INVALID';
  }
  if (
    !Number.isInteger(whenYear) ||
    whenYear < IDEA_WHEN_MIN_YEAR ||
    whenYear > IDEA_WHEN_MAX_YEAR
  ) {
    return 'TRIP_IDEA_WHEN_INVALID';
  }
  if (whenMonth !== null && (!Number.isInteger(whenMonth) || whenMonth < 1 || whenMonth > 12)) {
    return 'TRIP_IDEA_WHEN_INVALID';
  }

  return null;
}
export function normalizeIdeaNotes(notes: null | string): null | string {
  if (notes === null) {
    return null;
  }

  const trimmed = notes.trim();

  return trimmed.length === 0 ? null : trimmed;
}

// Spec 164 FR 17, 18: the status transitions allowed around IDEA (non-idea statuses keep 143's rules).
export interface TripCursor {
  date: string;
  id: string;
  // CURRENT only: 0 = IN_PROGRESS, 1 = PLANNING (the list shows the trips in progress first).
  rank: number;
}

export function checkStatusTransition(
  current: TripStatus | undefined,
  next: TripStatus | undefined,
  isCreate: boolean,
): 'TRIP_STATUS_NOT_ALLOWED' | null {
  if (isCreate) {
    const target = next ?? TripStatus.PLANNING;
    const allowed: TripStatus[] = [
      TripStatus.PLANNING,
      TripStatus.IN_PROGRESS,
      TripStatus.DONE,
      TripStatus.IDEA,
    ];

    return allowed.includes(target) ? null : 'TRIP_STATUS_NOT_ALLOWED';
  }
  if (next === undefined || current === undefined || next === current) {
    return null;
  }
  if (current === TripStatus.IDEA) {
    return next === TripStatus.PLANNING ||
      next === TripStatus.IN_PROGRESS ||
      next === TripStatus.DONE
      ? null
      : 'TRIP_STATUS_NOT_ALLOWED';
  }
  if (next === TripStatus.IDEA) {
    return current === TripStatus.PLANNING || current === TripStatus.CANCELLED
      ? null
      : 'TRIP_STATUS_NOT_ALLOWED';
  }

  return null;
}
// Spec 164 FR 9: IDEAS orders by when key (nulls last), then created_at desc, then id.
export interface TripIdeasCursor {
  createdAt: string;
  id: string;
  whenSort: null | number;
}

const CURRENT_CURSOR = /^([01]):(\d{4}-\d{2}-\d{2})\|(.+)$/;
const PAST_CURSOR = /^(\d{4}-\d{2}-\d{2})\|(.+)$/;
const IDEAS_CURSOR = /^(\d+|N):([^|]+)\|(.+)$/;

// FR 19, 164 FR 9: opaque keyset cursor of the last item of a page; `null` when malformed for the group.
export function formatCursor(
  group: TripGroup,
  trip: {
    createdAt?: Date;
    startDate?: string;
    whenMonth?: null | number;
    whenYear?: null | number;
  } & Pick<TripEntity, 'id' | 'status'>,
): string {
  if (group === TripGroup.IDEAS) {
    const when = whenSortKey(trip.whenYear ?? null, trip.whenMonth ?? null);
    const createdAt = (trip.createdAt ?? new Date(0)).toISOString();

    return `${when ?? 'N'}:${createdAt}|${trip.id}`;
  }
  if (group === TripGroup.PAST) {
    return `${trip.startDate ?? ''}|${trip.id}`;
  }

  return `${trip.status === TripStatus.IN_PROGRESS ? 0 : 1}:${trip.startDate ?? ''}|${trip.id}`;
}
export function parseCursor(group: TripGroup.IDEAS, cursor: string): null | TripIdeasCursor;
export function parseCursor(
  group: TripGroup.CURRENT | TripGroup.PAST,
  cursor: string,
): null | TripCursor;
export function parseCursor(group: TripGroup, cursor: string): null | TripCursor | TripIdeasCursor;
export function parseCursor(group: TripGroup, cursor: string): null | TripCursor | TripIdeasCursor {
  if (group === TripGroup.IDEAS) {
    const match = IDEAS_CURSOR.exec(cursor);

    if (!match || Number.isNaN(Date.parse(match[2]))) {
      return null;
    }

    return {
      createdAt: match[2],
      id: match[3],
      whenSort: match[1] === 'N' ? null : Number(match[1]),
    };
  }
  if (group === TripGroup.CURRENT) {
    const match = CURRENT_CURSOR.exec(cursor);

    return match ? { date: match[2], id: match[3], rank: Number(match[1]) } : null;
  }

  const match = PAST_CURSOR.exec(cursor);

  return match ? { date: match[1], id: match[2], rank: 0 } : null;
}
