import { FloatingState } from '@routine/domain/entity/RoutineTaskEntity';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { addDays, addMonths } from '@routine/domain/service/LocalDay';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

export interface ScheduledTask {
  endDate: null | string;
  // Spec 185: present on a FROM_LAST_DONE task; the functions below then answer from the open date and the loaded marks.
  floating?: FloatingState;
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

// Spec 185: `day` plus `times` intervals of an INTERVAL frequency (months and years clamp to the month end; `day` itself is
// the reference, so `times` steps never drift). Other kinds have no interval and return `day`.
export function addCalendarInterval(day: string, frequency: TaskFrequency, times = 1): string {
  if (frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return day;
  }

  const steps = frequency.interval * times;

  switch (frequency.unit) {
    case RecurrenceUnit.DAY:
      return addDays(day, steps);
    case RecurrenceUnit.MONTH:
      return addMonths(day, steps);
    case RecurrenceUnit.WEEK:
      return addDays(day, steps * 7);
    case RecurrenceUnit.YEAR:
      return addMonths(day, steps * 12);
  }
}
// Spec 185: the open date of a FROM_LAST_DONE task: the anchor plus one interval (the start date without an anchor), never
// before the start date nor on or before `after` (the latest loaded mark date); null past the end date or for a non-interval.
export function floatingOpenDate(
  task: Pick<ScheduledTask, 'endDate' | 'frequency' | 'startDate'>,
  anchor: null | string,
  after: null | string = null,
): null | string {
  if (task.frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return null;
  }

  let open = anchor === null ? task.startDate : addCalendarInterval(anchor, task.frequency);

  if (open < task.startDate) {
    open = task.startDate;
  }

  while (after !== null && open <= after) {
    open = addCalendarInterval(open, task.frequency);
  }

  return task.endDate !== null && open > task.endDate ? null : open;
}
// Spec 185: the open date of an attached task (null without the floating state).
export function openDateOf(task: ScheduledTask): null | string {
  return task.floating
    ? floatingOpenDate(task, task.floating.anchor, latestOf(task.floating))
    : null;
}

function inLife(task: ScheduledTask, day: string): boolean {
  return day >= task.startDate && (task.endDate === null || day <= task.endDate);
}
function latestOf(state: FloatingState): null | string {
  let latest: null | string = null;

  for (const day of state.markDates) {
    if (latest === null || day > latest) {
      latest = day;
    }
  }

  return latest;
}
// The calendar task that holds the open date and the projected ones: a fixed interval from the open date.
function loadedMarkDates(
  task: ScheduledTask,
  state: FloatingState,
  first: string,
  last: string,
): string[] {
  return [...state.markDates].filter((day) => day >= first && day <= last && inLife(task, day));
}
function shadowOf(task: ScheduledTask, state: FloatingState): null | ScheduledTask {
  const open = floatingOpenDate(task, state.anchor, latestOf(state));

  if (open === null || task.frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return null;
  }

  const frequency: TaskFrequency =
    task.frequency.unit === RecurrenceUnit.WEEK
      ? { ...task.frequency, weekdays: [isoWeekday(open)] }
      : task.frequency;

  return { endDate: task.endDate, frequency, startDate: open };
}

// Spec 173 FR 6-9: is the task due on `date` (`YYYY-MM-DD`)? TIMES_PER_WEEK has no fixed days, so never.
export function isDueOn(task: ScheduledTask, date: string): boolean {
  const state = task.floating;

  if (state) {
    const shadow = shadowOf(task, state);

    return (
      inLife(task, date) &&
      (state.markDates.has(date) || (shadow !== null && calendarIsDueOn(shadow, date)))
    );
  }

  return calendarIsDueOn(task, date);
}

function calendarIsDueOn(task: ScheduledTask, date: string): boolean {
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
  const state = task.floating;

  if (state) {
    const shadow = shadowOf(task, state);
    const dates = new Set([
      ...(shadow === null ? [] : calendarDueDatesBetween(shadow, from, to)),
      ...loadedMarkDates(task, state, from, to),
    ]);

    return [...dates].sort();
  }

  return calendarDueDatesBetween(task, from, to);
}

function calendarDueDatesBetween(task: ScheduledTask, from: string, to: string): string[] {
  const first = from < task.startDate ? task.startDate : from;
  const last = task.endDate !== null && task.endDate < to ? task.endDate : to;
  const dates: string[] = [];

  for (let ms = toMs(first); ms <= toMs(last); ms += DAY_MS) {
    const day = fromMs(ms);

    if (calendarIsDueOn(task, day)) {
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
  const state = task.floating;

  if (state) {
    const shadow = shadowOf(task, state);
    const marks = loadedMarkDates(task, state, from, addDays(toExclusive, -1));
    const overlap =
      shadow === null ? 0 : marks.filter((day) => calendarIsDueOn(shadow, day)).length;

    return shadow === null
      ? marks.length
      : marks.length - overlap + calendarCountDueBetween(shadow, from, toExclusive);
  }

  return calendarCountDueBetween(task, from, toExclusive);
}

function calendarCountDueBetween(task: ScheduledTask, from: string, toExclusive: string): number {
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
  const state = task.floating;

  if (state) {
    const shadow = shadowOf(task, state);
    const projected = shadow === null ? null : calendarFirstDueOnOrAfter(shadow, from);
    const marked = loadedMarkDates(task, state, from, '9999-12-31').sort()[0] ?? null;

    if (projected === null || (marked !== null && marked < projected)) {
      return marked;
    }

    return projected;
  }

  return calendarFirstDueOnOrAfter(task, from);
}

function calendarFirstDueOnOrAfter(task: ScheduledTask, from: string): null | string {
  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return null;
  }

  const first = from < task.startDate ? task.startDate : from;

  for (let offset = 0; offset <= NEXT_DUE_HORIZON_DAYS; offset += 1) {
    const day = addDays(first, offset);

    if (task.endDate !== null && day > task.endDate) {
      return null;
    }

    if (calendarIsDueOn(task, day)) {
      return day;
    }
  }

  return null;
}
// Spec 175: the first due day strictly after `date`.
export function nextDueAfter(task: ScheduledTask, date: string): null | string {
  return firstDueOnOrAfter(task, addDays(date, 1));
}

const DAYS_PER_MONTH = 30.4375;
const DAYS_PER_YEAR = 365.25;
const DAYS_PER_WEEK = 7;

// Spec 186 (FR 21): the average number of due days per day, used to turn a link quantity into a daily stock demand.
// TIMES_PER_WEEK is t/7 (no Monday/Sunday convention); ONCE has no recurring demand; a FROM_LAST_DONE task uses its interval
// with the calendar form of its unit. The caller decides about archived tasks.
export function averagePerDay(task: Pick<ScheduledTask, 'frequency'>): number {
  const frequency = task.frequency;

  switch (frequency.kind) {
    case RoutineFrequencyKind.INTERVAL:
      break;
    case RoutineFrequencyKind.ONCE:
      return 0;
    case RoutineFrequencyKind.TIMES_PER_WEEK:
      return frequency.timesPerWeek / DAYS_PER_WEEK;
  }

  switch (frequency.unit) {
    case RecurrenceUnit.DAY:
      return 1 / frequency.interval;
    case RecurrenceUnit.MONTH:
      return 1 / (DAYS_PER_MONTH * frequency.interval);
    case RecurrenceUnit.WEEK: {
      const days = frequency.weekdays.length > 0 ? frequency.weekdays.length : 1;

      return days / (DAYS_PER_WEEK * frequency.interval);
    }
    case RecurrenceUnit.YEAR:
      return 1 / (DAYS_PER_YEAR * frequency.interval);
  }
}
