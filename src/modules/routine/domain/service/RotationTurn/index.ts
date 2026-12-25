import { RecurrenceUnit, RoutineFrequencyKind, RoutineRotationUnit } from '@routine/domain/enum';
import { addDays, periodsBetween, periodStart } from '@routine/domain/service/LocalDay';
import {
  countDueBetween,
  firstDueOnOrAfter,
  isDueOn,
  nextDueAfter,
  openDateOf,
  ScheduledTask,
} from '@routine/domain/service/RoutineSchedule';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';

export interface RotationTurnOn {
  date: string;
  userId: string;
}

type PeriodUnit = 'MONTH' | 'WEEK';

// The next day of a period start (first of the next month, or the next Monday).
function nextPeriodStart(start: string, unit: PeriodUnit): string {
  return unit === 'WEEK' ? addDays(start, 7) : periodStart(addDays(start, 31), 'MONTH');
}

// True when the task has a due day in every period of that unit, so counting periods needs no scan.
function dueInEveryPeriod(task: ScheduledTask, unit: PeriodUnit): boolean {
  const frequency = task.frequency;

  if (frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return true;
  }

  if (frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return false;
  }

  const length = unit === 'WEEK' ? 7 : 28;

  switch (frequency.unit) {
    case RecurrenceUnit.DAY:
      return frequency.interval <= length;
    case RecurrenceUnit.MONTH:
      return unit === 'MONTH' && frequency.interval === 1;
    case RecurrenceUnit.WEEK:
      return frequency.interval * 7 <= length;
    default:
      return false;
  }
}
// How many periods in `[fromStart, toStart)` (period starts) hold at least one due day.
function activePeriods(
  task: ScheduledTask,
  unit: PeriodUnit,
  fromStart: string,
  toStart: string,
): number {
  if (toStart <= fromStart) {
    return 0;
  }

  if (dueInEveryPeriod(task, unit)) {
    return periodsBetween(fromStart, toStart, unit);
  }

  let count = 0;

  for (let start = fromStart; start < toStart; start = nextPeriodStart(start, unit)) {
    if (countDueBetween(task, start, nextPeriodStart(start, unit)) > 0) {
      count += 1;
    }
  }

  return count;
}
function hasTurn(task: ScheduledTask, date: string): boolean {
  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return date >= task.startDate && (task.endDate === null || date <= task.endDate);
  }

  return isDueOn(task, date);
}
function periodUnitOf(task: ScheduledTask, unit: RoutineRotationUnit): null | PeriodUnit {
  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return 'WEEK';
  }

  switch (unit) {
    case RoutineRotationUnit.MONTH:
      return 'MONTH';
    case RoutineRotationUnit.WEEK:
      return 'WEEK';
    default:
      return null;
  }
}
// Positive modulo.
function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

// Spec 175 FR 6: how many turns passed between the anchor and the date (negative before the anchor).
function turnsFromAnchor(task: ScheduledTask, rotation: RoutineRotation, date: string): number {
  const unit = periodUnitOf(task, rotation.unit);
  const anchor = rotation.anchorDate;

  if (unit === null) {
    return date >= anchor
      ? countDueBetween(task, anchor, date)
      : -countDueBetween(task, date, anchor);
  }

  const anchorStart = periodStart(anchor, unit);
  const dateStart = periodStart(date, unit);

  return dateStart >= anchorStart
    ? activePeriods(task, unit, anchorStart, dateStart)
    : -activePeriods(task, unit, dateStart, anchorStart);
}

// Spec 185 decision 10: `date` in whole steps of the interval after the open date (a projected date; 0 is the open date).
function stepsAfter(task: ScheduledTask, open: string, date: string): number {
  const frequency = task.frequency;

  if (frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return 0;
  }

  const days = Math.round((Date.parse(date) - Date.parse(open)) / 86_400_000);
  const [openYear, openMonth] = open.split('-').map(Number);
  const [year, month] = date.split('-').map(Number);
  const months = (year - openYear) * 12 + (month - openMonth);

  switch (frequency.unit) {
    case RecurrenceUnit.DAY:
      return Math.round(days / frequency.interval);
    case RecurrenceUnit.MONTH:
      return Math.round(months / frequency.interval);
    case RecurrenceUnit.WEEK:
      return Math.round(days / (7 * frequency.interval));
    case RecurrenceUnit.YEAR:
      return Math.round(months / (12 * frequency.interval));
  }
}
// Spec 185 decision 10: the open date has the member after the ones that closed since the anchor, each projected date the next
// one. A loaded mark date (the caller reads the stored turn first) falls back to the members before the open one.
function floatingPosition(
  task: ScheduledTask,
  rotation: RoutineRotation,
  state: NonNullable<ScheduledTask['floating']>,
  date: string,
): number {
  const size = rotation.memberIds.length;
  const open = openDateOf(task);
  const base = rotation.anchorPosition + state.closedSinceRotation;

  if (state.markDates.has(date) && (open === null || date < open)) {
    const after = [...state.markDates].filter((day) => day > date).length;

    return wrap(base - 1 - after, size);
  }

  return wrap(base + (open === null ? 0 : stepsAfter(task, open, date)), size);
}

// The position (index in `memberIds`) whose turn it is on `date`; null when nobody has the turn that day.
export function turnPositionOn(
  task: ScheduledTask,
  rotation: RoutineRotation,
  date: string,
): null | number {
  const size = rotation.memberIds.length;

  if (size === 0 || !hasTurn(task, date)) {
    return null;
  }

  if (task.floating) {
    return floatingPosition(task, rotation, task.floating, date);
  }

  return wrap(rotation.anchorPosition + turnsFromAnchor(task, rotation, date), size);
}
// The user whose turn it is on `date` (pure function of the calendar: marks never move it).
export function turnOn(
  task: ScheduledTask,
  rotation: RoutineRotation,
  date: string,
): null | string {
  const position = turnPositionOn(task, rotation, date);

  return position === null ? null : rotation.memberIds[position];
}
// The next due day after `date` and its turn.
export function nextAfter(
  task: ScheduledTask,
  rotation: RoutineRotation,
  date: string,
): null | RotationTurnOn {
  const next = nextDueAfter(task, date);

  if (next === null) {
    return null;
  }

  const userId = turnOn(task, rotation, next);

  return userId === null ? null : { date: next, userId };
}
// The next `count` due days from `from` (included) with their turns.
export function nextTurns(
  task: ScheduledTask,
  rotation: RoutineRotation,
  from: string,
  count: number,
): RotationTurnOn[] {
  const turns: RotationTurnOn[] = [];
  let date = firstDueOnOrAfter(task, from);

  while (date !== null && turns.length < count) {
    const userId = turnOn(task, rotation, date);

    if (userId !== null) {
      turns.push({ date, userId });
    }

    date = nextDueAfter(task, date);
  }

  return turns;
}
