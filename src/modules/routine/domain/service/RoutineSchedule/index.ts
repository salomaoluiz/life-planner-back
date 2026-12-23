import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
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

// Spec 175: how far `firstDueOnOrAfter` looks for the next due day (about ten years).
const NEXT_DUE_HORIZON_DAYS = 3700;

function countInWeek(
  task: { frequency: { weekdays: number[] } } & ScheduledTask,
  weekMonday: string,
  first: string,
  last: string,
): number {
  return task.frequency.weekdays.filter((weekday) => {
    const day = fromMs(toMs(weekMonday) + (weekday - 1) * DAY_MS);

    return day >= first && day <= last;
  }).length;
}
function countMonthlyOrYearly(task: ScheduledTask, first: string, last: string): number {
  const frequency = task.frequency;

  if (frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return 0;
  }

  const [startYear, startMonth, startDay] = parts(task.startDate);
  const yearly = frequency.unit === RecurrenceUnit.YEAR;
  const stepMonths = frequency.interval * (yearly ? 12 : 1);
  const [firstYear, firstMonth] = parts(first);
  const gone = (firstYear - startYear) * 12 + (firstMonth - startMonth);
  let step = Math.max(0, Math.floor(gone / stepMonths) - 1);
  let count = 0;

  for (;;) {
    const total = startYear * 12 + (startMonth - 1) + step * stepMonths;
    const year = Math.floor(total / 12);
    const month = (total % 12) + 1;
    const day = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
      Math.min(startDay, daysInMonth(year, month)),
    ).padStart(2, '0')}`;

    if (day > last) {
      return count;
    }

    if (day >= first) {
      count += 1;
    }

    step += 1;
  }
}

// Spec 175: how many due days fall in `[from, toExclusive)`; closed form for DAY and WEEK, a loop over the steps for MONTH and YEAR.
export function countDueBetween(task: ScheduledTask, from: string, toExclusive: string): number {
  const first = from < task.startDate ? task.startDate : from;
  const lastDay = addDays(toExclusive, -1);
  const last = task.endDate !== null && task.endDate < lastDay ? task.endDate : lastDay;

  if (first > last) {
    return 0;
  }

  const frequency = task.frequency;

  if (frequency.kind === RoutineFrequencyKind.ONCE) {
    return task.startDate >= first && task.startDate <= last ? 1 : 0;
  }

  if (frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return 0;
  }

  if (frequency.unit === RecurrenceUnit.DAY) {
    const fromIndex = Math.ceil(daysBetween(task.startDate, first) / frequency.interval);
    const toIndex = Math.floor(daysBetween(task.startDate, last) / frequency.interval);

    return Math.max(0, toIndex - fromIndex + 1);
  }

  if (frequency.unit === RecurrenceUnit.WEEK) {
    const weeked = { ...task, frequency };
    const startMonday = mondayOf(task.startDate);
    const firstWeek = daysBetween(startMonday, mondayOf(first)) / 7;
    const lastWeek = daysBetween(startMonday, mondayOf(last)) / 7;
    const step = frequency.interval;

    function active(week: number): boolean {
      return week % step === 0;
    }
    function weekMonday(week: number): string {
      return fromMs(toMs(startMonday) + week * 7 * DAY_MS);
    }

    if (firstWeek === lastWeek) {
      return active(firstWeek) ? countInWeek(weeked, weekMonday(firstWeek), first, last) : 0;
    }

    const edges =
      (active(firstWeek) ? countInWeek(weeked, weekMonday(firstWeek), first, last) : 0) +
      (active(lastWeek) ? countInWeek(weeked, weekMonday(lastWeek), first, last) : 0);
    const middle = Math.max(0, Math.floor((lastWeek - 1) / step) - Math.floor(firstWeek / step));

    return edges + middle * frequency.weekdays.length;
  }

  return countMonthlyOrYearly(task, first, last);
}

// Spec 175: the first due day on or after `from`, or null (ended, never due, or nothing within about ten years).
export function firstDueOnOrAfter(task: ScheduledTask, from: string): null | string {
  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return null;
  }

  const first = from < task.startDate ? task.startDate : from;

  for (let offset = 0; offset <= NEXT_DUE_HORIZON_DAYS; offset += 1) {
    const day = addDays(first, offset);

    if (task.endDate !== null && day > task.endDate) {
      return null;
    }

    if (isDueOn(task, day)) {
      return day;
    }
  }

  return null;
}
// Spec 175: the first due day strictly after `date`.
export function nextDueAfter(task: ScheduledTask, date: string): null | string {
  return firstDueOnOrAfter(task, addDays(date, 1));
}
