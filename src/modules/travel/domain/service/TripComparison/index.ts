import { TripStatus } from '@travel/domain/enum';

// Spec 148 FR 16 to 18. Pure: the join key of the category rows, the default selection and the lowest/highest marks.
export interface ComparisonCategory {
  amounts: Record<string, number>;
  key: string;
  marks: Extremes | null;
  name: null | string;
  perDay: Record<string, number>;
}
export interface ComparisonCategoryInput {
  // `null` is "No category".
  amount: number;
  name: null | string;
  tripId: string;
}
export interface Extremes {
  highest: string;
  lowest: string;
}

export const MAX_COMPARED = 4;
export const MIN_COMPARED = 2;
const DEFAULT_COUNT = 3;

// FR 18: case- and accent-insensitive, trimmed.
export function categoryKey(name: null | string): string {
  if (name === null) {
    return '';
  }

  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}
// FR 16: the most recent DONE trips by end date (fewer when there are fewer).
export function defaultSelection(
  trips: { endDate: string; id: string; status: TripStatus }[],
): string[] {
  return trips
    .filter((trip) => trip.status === TripStatus.DONE)
    .sort((a, b) => b.endDate.localeCompare(a.endDate) || a.id.localeCompare(b.id))
    .slice(0, DEFAULT_COUNT)
    .map((trip) => trip.id);
}
// FR 17: needs two values at least; a row where every value is equal has nothing to mark.
export function markExtremes(values: Record<string, null | number>): Extremes | null {
  const entries = Object.entries(values).filter(
    (entry): entry is [string, number] => entry[1] !== null,
  );

  if (entries.length < 2) {
    return null;
  }

  const lowest = entries.reduce((best, entry) => (entry[1] < best[1] ? entry : best));
  const highest = entries.reduce((best, entry) => (entry[1] > best[1] ? entry : best));

  return lowest[1] === highest[1] ? null : { highest: highest[0], lowest: lowest[0] };
}
// FR 18: root categories joined by key across the trips, sorted by the sum, rows that are zero everywhere hidden.
export function buildCategoryRows(
  inputs: ComparisonCategoryInput[],
  days: Record<string, number>,
): ComparisonCategory[] {
  const tripIds = Object.keys(days);
  const rows = new Map<string, ComparisonCategory>();

  for (const input of inputs) {
    const key = categoryKey(input.name);
    const row = rows.get(key) ?? {
      amounts: Object.fromEntries(tripIds.map((id) => [id, 0])),
      key,
      marks: null,
      name: input.name,
      perDay: {},
    };

    row.amounts[input.tripId] = (row.amounts[input.tripId] ?? 0) + input.amount;
    rows.set(key, row);
  }

  return [...rows.values()]
    .filter((row) => Object.values(row.amounts).some((amount) => amount !== 0))
    .map((row) => ({
      ...row,
      marks: markExtremes(row.amounts),
      perDay: Object.fromEntries(
        tripIds.map((id) => [id, Math.floor((row.amounts[id] ?? 0) / Math.max(1, days[id] ?? 1))]),
      ),
    }))
    .sort(
      (a, b) =>
        Object.values(b.amounts).reduce((sum, amount) => sum + amount, 0) -
        Object.values(a.amounts).reduce((sum, amount) => sum + amount, 0),
    );
}
