import { TripEntity, TripTravelerEntity } from '@travel/domain/entity/TripEntity';
import { MAX_TRIP_DAYS, TripGroup, TripStatus, TripTravelerKind } from '@travel/domain/enum';
import { NewTripTraveler } from '@travel/domain/repository';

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
export interface TripCursor {
  date: string;
  id: string;
  // CURRENT only: 0 = IN_PROGRESS, 1 = PLANNING (the list shows the trips in progress first).
  rank: number;
}

export function statusChanged(current: Pick<TripEntity, 'status'>, next: TripEntity['status']) {
  return current.status !== next;
}

const CURRENT_CURSOR = /^([01]):(\d{4}-\d{2}-\d{2})\|(.+)$/;
const PAST_CURSOR = /^(\d{4}-\d{2}-\d{2})\|(.+)$/;

// FR 19: opaque keyset cursor of the last item of a page; `null` when malformed for the group.
export function formatCursor(
  group: TripGroup,
  trip: Pick<TripEntity, 'id' | 'startDate' | 'status'>,
): string {
  if (group === TripGroup.PAST) {
    return `${trip.startDate}|${trip.id}`;
  }

  return `${trip.status === TripStatus.IN_PROGRESS ? 0 : 1}:${trip.startDate}|${trip.id}`;
}
export function parseCursor(group: TripGroup, cursor: string): null | TripCursor {
  if (group === TripGroup.CURRENT) {
    const match = CURRENT_CURSOR.exec(cursor);

    return match ? { date: match[2], id: match[3], rank: Number(match[1]) } : null;
  }

  const match = PAST_CURSOR.exec(cursor);

  return match ? { date: match[1], id: match[2], rank: 0 } : null;
}
