// Spec 141: the pure agenda of the spaced reviews. Dates are `YYYY-MM-DD` strings; the maths run on whole days since
// the epoch, so there is no time zone in here. Randomness comes from a seeded source so the results are reproducible.
export type Random = () => number;
export interface ScheduledReview {
  assetId: string;
  date: string;
}

const DAY_MS = 86_400_000;
// FR 7: the next review is drawn in the last 15% of the window.
const NEAR_END_RATIO = 0.85;
const POSTPONE_DAYS = 7;

export function dateToDay(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}
export function dayToDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

// FR 1: calendar days between `today` and `today + months`, the end of the month clamped.
export function windowDays(today: string, months: number): number {
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();

  target.setUTCDate(Math.min(day, lastDay));

  return dateToDay(target.toISOString().slice(0, 10)) - dateToDay(today);
}

// FR 5: one review per day while the assets fit the window, `ceil(N / W)` after it.
export function dailyCapacity(assets: number, window: number): number {
  return Math.max(1, Math.ceil(assets / window));
}

// FR 13: mulberry32 over a string hash, so the same seed always draws the same days.
export function makeRandom(seed: string): Random {
  let hash = 1_779_033_703 ^ seed.length;

  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 3_432_918_353);
    hash = (hash << 13) | (hash >>> 19);
  }

  let state = hash >>> 0;

  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;

    let value = state;

    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function countByDay(dates: string[]): Map<number, number> {
  const counts = new Map<number, number>();

  for (const date of dates) {
    const day = dateToDay(date);

    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  return counts;
}
function isFree(counts: Map<number, number>, day: number, capacity: number): boolean {
  return (counts.get(day) ?? 0) < capacity;
}
function take(counts: Map<number, number>, day: number): void {
  counts.set(day, (counts.get(day) ?? 0) + 1);
}

// The nearest free day to `wanted` inside [low, high]: later first, then earlier. `undefined` when none is free.
function nearestFree(
  counts: Map<number, number>,
  wanted: number,
  low: number,
  high: number,
  capacity: number,
): number | undefined {
  for (let step = 0; step <= high - low; step += 1) {
    if (wanted + step <= high && isFree(counts, wanted + step, capacity)) {
      return wanted + step;
    }
    if (wanted - step >= low && isFree(counts, wanted - step, capacity)) {
      return wanted - step;
    }
  }

  return undefined;
}
function shuffle<T>(items: T[], random: Random): T[] {
  const result = [...items];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));

    [result[index], result[other]] = [result[other] as T, result[index] as T];
  }

  return result;
}

// FR 6 core: the assets in the given order, one slot of `R / N` days each with a jitter inside the slot.
function spreadInOrder(
  assetIds: string[],
  today: string,
  window: number,
  random: Random,
  fixedDates: string[],
): ScheduledReview[] {
  const low = dateToDay(today) + 1;
  const high = dateToDay(today) + window - 1;
  const range = high - low + 1;
  const counts = countByDay(fixedDates);
  const capacity = Math.max(
    dailyCapacity(assetIds.length + fixedDates.length, window),
    Math.ceil((assetIds.length + fixedDates.length) / range),
  );
  const slot = range / Math.max(assetIds.length, 1);

  return assetIds.map((assetId, position) => {
    const wanted = Math.min(
      high,
      Math.max(low, low + Math.floor(position * slot + random() * slot)),
    );
    const day = nearestFree(counts, wanted, low, high, capacity) ?? wanted;

    take(counts, day);

    return { assetId, date: dayToDate(day) };
  });
}

// FR 6: turning reviews on. Every asset gets a day between tomorrow and the end of the window.
export function initialSpread(
  assetIds: string[],
  today: string,
  window: number,
  random: Random,
): ScheduledReview[] {
  return spreadInOrder(shuffle(assetIds, random), today, window, random, []);
}

// FR 3: a new window re-spreads only the future dates, keeping their relative order; `fixedDates` (overdue and today)
// keep their place and block their days.
export function respread(
  entries: { assetId: string; nextReviewOn: string }[],
  fixedDates: string[],
  today: string,
  window: number,
  random: Random,
): ScheduledReview[] {
  const ordered = [...entries].sort(
    (a, b) => a.nextReviewOn.localeCompare(b.nextReviewOn) || a.assetId.localeCompare(b.assetId),
  );

  return spreadInOrder(
    ordered.map((entry) => entry.assetId),
    today,
    window,
    random,
    fixedDates,
  );
}

// FR 7-8: after a review on `reviewedOn`, a free day near the end of the window; never later than `reviewedOn + W`.
export function nextAfterReview(
  reviewedOn: string,
  window: number,
  takenDates: string[],
  random: Random,
  capacity = 1,
): string {
  const counts = countByDay(takenDates);
  const start = dateToDay(reviewedOn);
  const low = start + Math.ceil(NEAR_END_RATIO * window);
  const high = start + window;
  const free: number[] = [];

  for (let day = low; day <= high; day += 1) {
    if (isFree(counts, day, capacity)) {
      free.push(day);
    }
  }

  if (free.length > 0) {
    return dayToDate(free[Math.floor(random() * free.length)] as number);
  }

  for (let day = low - 1; day > start; day -= 1) {
    if (isFree(counts, day, capacity)) {
      return dayToDate(day);
    }
  }

  let best = high;

  for (let day = high; day >= low; day -= 1) {
    if ((counts.get(day) ?? 0) <= (counts.get(best) ?? 0)) {
      best = day;
    }
  }

  return dayToDate(best);
}

// FR 10: the first free day on or after `max(today, current) + 7`.
export function postpone(
  currentDate: string,
  today: string,
  takenDates: string[],
  capacity = 1,
): string {
  const counts = countByDay(takenDates);
  let day = Math.max(dateToDay(today), dateToDay(currentDate)) + POSTPONE_DAYS;

  while (!isFree(counts, day, capacity)) {
    day += 1;
  }

  return dayToDate(day);
}

// FR 11: the middle day of the longest run of free days in [tomorrow, today + W - 1]; the earliest run on a tie.
export function placeInLargestGap(
  today: string,
  window: number,
  takenDates: string[],
  capacity = 1,
): string {
  const counts = countByDay(takenDates);
  const low = dateToDay(today) + 1;
  const high = dateToDay(today) + window - 1;
  let best: { end: number; start: number } | undefined;
  let runStart: number | undefined;

  for (let day = low; day <= high + 1; day += 1) {
    const free = day <= high && isFree(counts, day, capacity);

    if (free && runStart === undefined) {
      runStart = day;
    }
    if (!free && runStart !== undefined) {
      if (!best || day - runStart > best.end - best.start + 1) {
        best = { end: day - 1, start: runStart };
      }

      runStart = undefined;
    }
  }

  if (best) {
    return dayToDate(Math.floor((best.start + best.end) / 2));
  }

  let lightest = low;

  for (let day = low; day <= high; day += 1) {
    if ((counts.get(day) ?? 0) < (counts.get(lightest) ?? 0)) {
      lightest = day;
    }
  }

  return dayToDate(lightest);
}
