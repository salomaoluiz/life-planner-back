import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

export interface ScheduledTask {
  endDate: null | string;
  frequency: TaskFrequency;
  startDate: string;
}

const DAY_MS = 86_400_000;

function daysBetween(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / DAY_MS);
}
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
function parts(day: string): [number, number, number] {
  const [year, month, date] = day.split('-').map(Number);

  return [year, month, date];
}
function toMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`);
}
// ISO weekday of a day: 1 = Monday ... 7 = Sunday.
export function isoWeekday(day: string): number {
  const value = new Date(toMs(day)).getUTCDay();

  return value === 0 ? 7 : value;
}

function mondayOf(day: string): string {
  return fromMs(toMs(day) - (isoWeekday(day) - 1) * DAY_MS);
}

// Spec 173 FR 6-9: is the task due on `date` (`YYYY-MM-DD`)? TIMES_PER_WEEK has no fixed days, so never.
export function isDueOn(task: ScheduledTask, date: string): boolean {
  if (date < task.startDate || (task.endDate !== null && date > task.endDate)) {
    return false;
  }

  const frequency = task.frequency;

  if (frequency.kind === RoutineFrequencyKind.ONCE) {
    return date === task.startDate;
  }

  if (frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return false;
  }

  const [startYear, startMonth, startDay] = parts(task.startDate);
  const [year, month, day] = parts(date);

  switch (frequency.unit) {
    case RecurrenceUnit.DAY:
      return daysBetween(task.startDate, date) % frequency.interval === 0;
    case RecurrenceUnit.MONTH: {
      const months = (year - startYear) * 12 + (month - startMonth);

      return (
        months % frequency.interval === 0 && day === Math.min(startDay, daysInMonth(year, month))
      );
    }
    case RecurrenceUnit.WEEK: {
      const weeks = daysBetween(mondayOf(task.startDate), mondayOf(date)) / 7;

      return weeks % frequency.interval === 0 && frequency.weekdays.includes(isoWeekday(date));
    }
    case RecurrenceUnit.YEAR:
      return (
        month === startMonth &&
        (year - startYear) % frequency.interval === 0 &&
        day === Math.min(startDay, daysInMonth(year, month))
      );
  }
}

// The due days inside `from..to` (inclusive), ascending.
export function dueDatesBetween(task: ScheduledTask, from: string, to: string): string[] {
  const first = from < task.startDate ? task.startDate : from;
  const last = task.endDate !== null && task.endDate < to ? task.endDate : to;
  const dates: string[] = [];

  for (let ms = toMs(first); ms <= toMs(last); ms += DAY_MS) {
    const day = fromMs(ms);

    if (isDueOn(task, day)) {
      dates.push(day);
    }
  }

  return dates;
}

// "n times each Monday-Sunday week" for TIMES_PER_WEEK, else null.
export function weekTarget(task: ScheduledTask): null | number {
  return task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK
    ? task.frequency.timesPerWeek
    : null;
}
