export interface ClockPreferences {
  lastSummaryOn: null | string;
  quietEndMinute: number;
  quietStartMinute: number;
  summaryMinute: number;
  timeZone: string;
}
export interface LocalMoment {
  // YYYY-MM-DD in the user's time zone.
  date: string;
  // Minutes since local midnight, 0-1439.
  minute: number;
}

// FR 9: a summary is never sent in the last minute of the day.
const LAST_SUMMARY_MINUTE = 1438;
const DAY_MS = 86_400_000;

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });

    return true;
  } catch {
    return false;
  }
}
export function localMoment(now: Date, timeZone: string): LocalMoment {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      minute: '2-digit',
      month: '2-digit',
      timeZone,
      year: 'numeric',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// FR 9: local time >= summaryTime, no summary yet on the local date, and before 23:59.
export function isDueForSummary(preferences: ClockPreferences, now: Date): boolean {
  const local = localMoment(now, preferences.timeZone);

  return (
    local.minute >= preferences.summaryMinute &&
    local.minute <= LAST_SUMMARY_MINUTE &&
    (preferences.lastSummaryOn === null || preferences.lastSummaryOn < local.date)
  );
}

// FR 14-15: urgent notices only once today's summary exists (or was empty).
export function isDueForUrgent(preferences: ClockPreferences, now: Date): boolean {
  return preferences.lastSummaryOn === localMoment(now, preferences.timeZone).date;
}

// FR 16: start and end may cross midnight; equal values mean no quiet hours.
export function addDaysToDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
export function isInsideQuietHours(
  minute: number,
  startMinute: number,
  endMinute: number,
): boolean {
  if (startMinute === endMinute) {
    return false;
  }

  return startMinute < endMinute
    ? minute >= startMinute && minute < endMinute
    : minute >= startMinute || minute < endMinute;
}

function offsetMs(at: Date, timeZone: string): number {
  const local = localMoment(at, timeZone);
  const asUtc = Date.parse(`${local.date}T00:00:00Z`) + local.minute * 60_000;

  return asUtc - Math.floor(at.getTime() / 60_000) * 60_000;
}

// The UTC instant at which `minute` happens on the local `date`.
export function instantOf(date: string, minute: number, timeZone: string): Date {
  const guess = Date.parse(`${date}T00:00:00Z`) + minute * 60_000;
  const first = guess - offsetMs(new Date(guess), timeZone);
  const second = guess - offsetMs(new Date(first), timeZone);

  return new Date(second);
}

// FR 16: when the push deliveries of a notice created `now` may leave (now itself outside quiet hours).
export function pushNotBefore(preferences: ClockPreferences, now: Date): Date {
  const local = localMoment(now, preferences.timeZone);

  if (!isInsideQuietHours(local.minute, preferences.quietStartMinute, preferences.quietEndMinute)) {
    return now;
  }

  // Before midnight the window ends tomorrow; after midnight (or in a same-day window) it ends today.
  const endsTomorrow =
    preferences.quietStartMinute > preferences.quietEndMinute &&
    local.minute >= preferences.quietStartMinute;

  return instantOf(
    endsTomorrow ? addDaysToDate(local.date, 1) : local.date,
    preferences.quietEndMinute,
    preferences.timeZone,
  );
}

// 'HH:mm' <-> minutes since midnight.
export function minuteOfTime(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);

  return hours * 60 + minutes;
}
export function timeOfMinute(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

const MINUTE_MS = 60_000;
const GAP_SEARCH_MINUTES = 180;

function localKey(at: Date, timeZone: string): number {
  const local = localMoment(at, timeZone);

  return Date.parse(`${local.date}T00:00:00Z`) / MINUTE_MS + local.minute;
}

// Spec 157 FR 8: a booking time is local without time zone; it is read in the user's current time zone. A time that does not
// exist (DST gap) moves forward to the first valid minute, a repeated one takes the earlier instant.
export function localToInstant(date: string, time: string, timeZone: string): Date {
  const minute = minuteOfTime(time);
  const wanted = Date.parse(`${date}T00:00:00Z`) / MINUTE_MS + minute;
  const guess = Date.parse(`${date}T00:00:00Z`) + minute * MINUTE_MS;
  const offsets = new Set(
    [-DAY_MS, DAY_MS].map((shift) => offsetMs(new Date(guess + shift), timeZone)),
  );
  const valid = [...offsets]
    .map((offset) => new Date(guess - offset))
    .filter((instant) => localKey(instant, timeZone) === wanted)
    .sort((a, b) => a.getTime() - b.getTime());

  if (valid.length > 0) {
    return valid[0];
  }

  const from =
    Math.min(...[...offsets].map((offset) => guess - offset)) - GAP_SEARCH_MINUTES * MINUTE_MS;

  for (let step = 0; step <= GAP_SEARCH_MINUTES * 2; step += 1) {
    const candidate = new Date(from + step * MINUTE_MS);

    if (localKey(candidate, timeZone) >= wanted) {
      return candidate;
    }
  }

  return new Date(guess);
}

// Spec 157 FR 10: a timed reminder inside the quiet hours is created 5 minutes before the window starts.
export const ANTICIPATION_MINUTES = 5;
export function anticipatedFireAt(
  fireAt: Date,
  preferences: Pick<ClockPreferences, 'quietEndMinute' | 'quietStartMinute' | 'timeZone'>,
): { anticipated: boolean; at: Date } {
  const { quietEndMinute, quietStartMinute, timeZone } = preferences;
  const local = localMoment(fireAt, timeZone);

  if (!isInsideQuietHours(local.minute, quietStartMinute, quietEndMinute)) {
    return { anticipated: false, at: fireAt };
  }

  const crosses = quietStartMinute > quietEndMinute;
  const startDate =
    crosses && local.minute < quietEndMinute ? addDaysToDate(local.date, -1) : local.date;
  const start = instantOf(startDate, quietStartMinute, timeZone);

  return { anticipated: true, at: new Date(start.getTime() - ANTICIPATION_MINUTES * MINUTE_MS) };
}
