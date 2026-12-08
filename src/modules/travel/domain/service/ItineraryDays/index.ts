import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';

const DAY_MS = 86_400_000;

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}
export function shiftDate(date: string, delta: number): string {
  return new Date(Date.parse(date) + delta * DAY_MS).toISOString().slice(0, 10);
}

// Spec 150 FR 1: the dates from start to end, inclusive.
export function datesOf(startDate: string, endDate: string): string[] {
  return Array.from({ length: daysBetween(startDate, endDate) + 1 }, (_, index) =>
    shiftDate(startDate, index),
  );
}
export function dayNumber(startDate: string, date: string): number {
  return daysBetween(startDate, date) + 1;
}
export function itemsByDate<T extends { day: string }>(items: T[]): Map<string, T[]> {
  const byDate = new Map<string, T[]>();

  items.forEach((item) => byDate.set(item.day, [...(byDate.get(item.day) ?? []), item]));

  return byDate;
}

// FR 18: days with at least one item.
export function plannedCount(dates: string[], items: { day: string }[]): number {
  const withItems = new Set(items.map((item) => item.day));

  return dates.filter((date) => withItems.has(date)).length;
}

// FR 21: items whose day left the trip dates, grouped by date ascending.
export function outsideGroups(
  items: TripItineraryItemEntity[],
  startDate: string,
  endDate: string,
): { date: string; items: TripItineraryItemEntity[] }[] {
  const outside = items.filter((item) => item.day < startDate || item.day > endDate);

  return [...itemsByDate(outside)]
    .map(([date, list]) => ({ date, items: list }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// FR 22: the shift applies only when the length is unchanged and the start moved.
export function shiftDelta(
  before: { endDate: string; startDate: string },
  after: { endDate: string; startDate: string },
): null | number {
  if (
    daysBetween(before.startDate, before.endDate) !== daysBetween(after.startDate, after.endDate)
  ) {
    return null;
  }

  return daysBetween(before.startDate, after.startDate);
}
