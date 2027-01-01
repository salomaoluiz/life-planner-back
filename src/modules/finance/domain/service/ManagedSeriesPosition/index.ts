import { RecurrenceFrequency } from '@finance/domain/service/RecurrenceInterval';
import { occurrenceDate, RecurrenceRule } from '@finance/domain/service/RecurrenceSchedule';

export type ManagedMode = 'CALENDAR' | 'FROM_LAST_DONE';
// Where a managed series stands: the anchor, the numbering and the open occurrence (`firstNumber - 1 + lastGeneratedNumber + 1`).
export interface ManagedPosition {
  // Number of occurrence 1 (counted from `startDate`).
  firstNumber: number;
  // Position (inside the series) of the last occurrence that is real or already passed.
  lastGeneratedNumber: number;
  // The date of the open occurrence; null when the task has none (ended or past its end date).
  nextOccurrenceDate: null | string;
  skippedNumbers: number[];
  startDate: string;
}
export interface ManagedPositionInput {
  // The highest occurrence number that already has a real row (0 without rows).
  highestRealNumber: number;
  mode: ManagedMode;
  // The task's open date (spec 188 FR 8); null when the task has no open date.
  openDate: null | string;
  rule: RecurrenceFrequency;
  skippedNumbers: number[];
  taskEndDate: null | string;
  // The first due date of the task (the anchor of a calendar task).
  taskStartDate: string;
}

// Searching for the open occurrence never walks further than this many steps (a daily task of about 55 years).
const MAX_STEPS = 20_000;

// Spec 188 FR 11: a pure function of the task (and its marks), so undo, edit and reorder never drift.
// Spec 188 section 14 (engineer decision): the 034 numbering (`date = startDate + (k - 1) steps`, `number = firstNumber - 1 + k`)
// cannot express a shifted rhythm with the original anchor, so for `FROM_LAST_DONE` the anchor is rewritten IN PLACE to the open
// date and the numbering continues after the highest real number (real rows keep their own date and number; nothing recomputes
// a real row from the anchor because series-wide edits are refused for managed series). For `CALENDAR` the anchor stays the
// task's first due date; the open occurrence is the first one on or after the open date and `firstNumber` grows only when the
// numbers would otherwise collide with a real row (a series that switched mode).
export function positionFor(input: ManagedPositionInput): ManagedPosition {
  const { highestRealNumber, mode, rule, skippedNumbers, taskEndDate, taskStartDate } = input;
  const openDate =
    input.openDate !== null && taskEndDate !== null && input.openDate > taskEndDate
      ? null
      : input.openDate;

  if (mode === 'FROM_LAST_DONE') {
    return {
      firstNumber: highestRealNumber + 1,
      lastGeneratedNumber: 0,
      nextOccurrenceDate: openDate,
      skippedNumbers,
      startDate: openDate ?? taskStartDate,
    };
  }

  const series: RecurrenceRule = { frequency: rule, startDate: taskStartDate };
  const k =
    openDate === null ? lastPositionOf(series, taskEndDate) + 1 : firstPositionOn(series, openDate);

  return {
    firstNumber: Math.max(1, highestRealNumber + 2 - k),
    lastGeneratedNumber: k - 1,
    nextOccurrenceDate: openDate === null ? null : occurrenceDate(series, k),
    skippedNumbers,
    startDate: taskStartDate,
  };
}
// The number the open occurrence takes when it becomes a real row.
export function openOccurrenceNumber(position: ManagedPosition): number {
  return position.firstNumber + position.lastGeneratedNumber;
}

// The first position whose date is on or after `date`.
function firstPositionOn(series: RecurrenceRule, date: string): number {
  for (let k = 1; k <= MAX_STEPS; k += 1) {
    if (occurrenceDate(series, k) >= date) {
      return k;
    }
  }

  return MAX_STEPS;
}
// The last position on or before the end date (0 without an end date: nothing to count).
function lastPositionOf(series: RecurrenceRule, endDate: null | string): number {
  if (endDate === null) {
    return 0;
  }

  let last = 0;

  for (let k = 1; k <= MAX_STEPS && occurrenceDate(series, k) <= endDate; k += 1) {
    last = k;
  }

  return last;
}
