export interface LocalClock {
  // Minutes since local midnight (0..1439).
  minutes: number;
  // The local calendar date, `YYYY-MM-DD`.
  today: string;
}

export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

const DAY_MS = 86_400_000;

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    month: '2-digit',
    timeZone,
    year: 'numeric',
  });
}
function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
function toMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`);
}

// `YYYY-MM-DD` plus (or minus) whole days, in pure UTC math (no zone traps).
export function addDays(date: string, days: number): string {
  return fromMs(toMs(date) + days * DAY_MS);
}

// Spec 174 FR 6: the user's calendar date and minute of day in their time zone; an unknown zone falls back to the default.
export function clockIn(timeZone: string, now: Date): LocalClock {
  const formatter = formatterFor(resolveTimeZone(timeZone));

  const values = new Map(formatter.formatToParts(now).map((part) => [part.type, part.value]));
  const hour = Number(values.get('hour')) % 24;

  return {
    minutes: hour * 60 + Number(values.get('minute')),
    today: `${values.get('year')}-${values.get('month')}-${values.get('day')}`,
  };
}

// The zone itself when it is a valid IANA name, else the default.
export function resolveTimeZone(timeZone: string): string {
  try {
    formatterFor(timeZone);

    return timeZone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

// Days between two `YYYY-MM-DD` dates (`to - from`).
export function daysBetween(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / DAY_MS);
}

// The Monday-to-Sunday week of a day.
export function weekBounds(date: string): { from: string; to: string } {
  const weekday = new Date(toMs(date)).getUTCDay();
  const from = addDays(date, -(weekday === 0 ? 6 : weekday - 1));

  return { from, to: addDays(from, 6) };
}
