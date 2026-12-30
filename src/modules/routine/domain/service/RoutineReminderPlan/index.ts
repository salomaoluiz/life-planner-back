import {
  ROUTINE_OVERDUE_PUSH_MINUTES,
  ROUTINE_REMINDER_WINDOW_MINUTES,
} from '@routine/domain/enum';
import { clockIn } from '@routine/domain/service/LocalDay';
import { nameKey } from '@routine/domain/service/RoutineRules';

// The API passes `localToInstant` of the notification clock: the routine module stays free of other modules.
export type ToInstant = (date: string, time: string, timeZone: string) => Date;

const MINUTE_MS = 60_000;

// Spec 180 FR 4: the reminder fires at the time of day of the due date read in the recipient's time zone.
export function fireAt(
  dueDate: string,
  time: string,
  timeZone: string,
  toInstant: ToInstant,
): Date {
  return toInstant(dueDate, time, timeZone);
}
// Spec 180 FR 14: the overdue push comes ROUTINE_OVERDUE_PUSH_MINUTES after the reminder.
export function lateAt(fire: Date): Date {
  return new Date(fire.getTime() + ROUTINE_OVERDUE_PUSH_MINUTES * MINUTE_MS);
}
// `now - window < instant <= now`: a missed tick window is dropped, never delivered late.
export function inWindow(
  instant: Date,
  now: Date,
  windowMinutes: number = ROUTINE_REMINDER_WINDOW_MINUTES,
): boolean {
  return (
    instant.getTime() <= now.getTime() &&
    instant.getTime() > now.getTime() - windowMinutes * MINUTE_MS
  );
}
// Spec 180 FR 8: an instant inside the quiet window (start/end minutes in the recipient's zone, may cross midnight; equal
// values mean none) is dropped: no anticipation, no delay.
export function inQuiet(
  instant: Date,
  quiet: { endMinute: number; startMinute: number },
  timeZone: string,
): boolean {
  const { endMinute, startMinute } = quiet;

  if (startMinute === endMinute) {
    return false;
  }

  const { minutes } = clockIn(timeZone, instant);

  return startMinute < endMinute
    ? minutes >= startMinute && minutes < endMinute
    : minutes >= startMinute || minutes < endMinute;
}
// `R|<user>|<ISO minute>` for a reminder, `L|...` for an overdue push: one notice per recipient and minute.
export function groupKey(kind: 'LATE' | 'REMINDER', userId: string, fire: Date): string {
  const minute = new Date(Math.floor(fire.getTime() / MINUTE_MS) * MINUTE_MS).toISOString();

  return `${kind === 'LATE' ? 'L' : 'R'}|${userId}|${minute}`;
}
// Routine name, then task name, ignoring case and accents.
export function sortItems<T extends { routineName: string; taskName: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      nameKey(a.routineName).localeCompare(nameKey(b.routineName)) ||
      nameKey(a.taskName).localeCompare(nameKey(b.taskName)),
  );
}
