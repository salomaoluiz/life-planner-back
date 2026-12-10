import { TripStatus } from '@travel/domain/enum';

export enum HomeMoment {
  AFTER = 'AFTER',
  BEFORE = 'BEFORE',
  DURING = 'DURING',
}
export enum HomePlacement {
  AFTER_INVESTMENTS = 'AFTER_INVESTMENTS',
  TOP = 'TOP',
}

export type HomeCard<T extends HomeTripFacts> = { moment: HomeMoment } & T;
export interface HomeTripFacts {
  createdAt: Date;
  dismissed: boolean;
  endDate: string;
  id: string;
  startDate: string;
  status: TripStatus;
}

const AFTER_DAYS = 7;
const DAY_MS = 86_400_000;

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
// Spec 154 FR 1: the moment of a trip for the caller's `today`, or null when it does not show.
export function momentOf(
  trip: Pick<HomeTripFacts, 'dismissed' | 'endDate' | 'startDate' | 'status'>,
  today: string,
): HomeMoment | null {
  if (trip.status === TripStatus.IN_PROGRESS) {
    if (trip.startDate > today) {
      return null;
    }
    if (trip.endDate >= today) {
      return HomeMoment.DURING;
    }

    return trip.dismissed ? null : HomeMoment.AFTER;
  }
  if (trip.status === TripStatus.DONE) {
    return !trip.dismissed && daysBetween(trip.endDate, today) <= AFTER_DAYS
      ? HomeMoment.AFTER
      : null;
  }
  if (trip.status === TripStatus.PLANNING) {
    return trip.endDate >= today ? HomeMoment.BEFORE : null;
  }

  return null;
}
// FR 2: DURING by start date, AFTER by the most recent end, then only the nearest PLANNING trip competes for a slot.
// The section shows the first two; `moreCount` is every other qualifying trip.
export function rankHomeTrips<T extends HomeTripFacts>(
  trips: T[],
  today: string,
): { cards: HomeCard<T>[]; moreCount: number } {
  const moments = trips.flatMap((trip) => {
    const moment = momentOf(trip, today);

    return moment ? [{ ...trip, moment }] : [];
  });
  function of(moment: HomeMoment) {
    return moments.filter((trip) => trip.moment === moment);
  }
  const during = of(HomeMoment.DURING).sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id),
  );
  const after = of(HomeMoment.AFTER).sort(
    (a, b) => b.endDate.localeCompare(a.endDate) || a.id.localeCompare(b.id),
  );
  const before = of(HomeMoment.BEFORE).sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  );
  const competing = [...during, ...after, ...before.slice(0, 1)];
  const cards = competing.slice(0, 2);

  return { cards, moreCount: moments.length - cards.length };
}
// FR 3: the section goes to the top while a shown card is a trip still IN_PROGRESS.
export function placementOf(cards: Pick<HomeTripFacts, 'status'>[]): HomePlacement | null {
  if (cards.length === 0) {
    return null;
  }

  return cards.some((card) => card.status === TripStatus.IN_PROGRESS)
    ? HomePlacement.TOP
    : HomePlacement.AFTER_INVESTMENTS;
}
