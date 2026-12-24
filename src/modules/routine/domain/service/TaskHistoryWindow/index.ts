import { HISTORY_LOOKBACK_MONTHS, HistoryPeriod, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  addDays,
  addMonths,
  dayIn,
  monthOf,
} from '@routine/domain/service/LocalDay';

// Spec 182 FR 4-7: where the numbers of a task start and end.
export interface HistoryWindow {
  // The earlier of the task and routine archive dates in the viewer zone, or null.
  archivedOn: null | string;
  // The first day that counts: the start date, or the day the schedule last changed when later.
  countFrom: string;
  // Today, or the archive date when the task is archived (the numbers freeze there).
  countUntil: string;
  // The first day of the 12 month lookback ending at `countUntil`.
  lookbackStart: string;
  // `max(countFrom, lookbackStart)`: the oldest day a streak or record walk reaches.
  lowerBound: string;
  // True when the lookback cuts the walk (`lookbackStart` is after `countFrom`).
  lowerBoundIsLookback: boolean;
}
export interface MonthRange {
  firstMonth: string;
  lastMonth: string;
}

function earlier(left: null | string, right: null | string): null | string {
  if (left === null) {
    return right;
  }

  return right === null || left < right ? left : right;
}

export function assertMonthInRange(month: string, range: MonthRange): void {
  if (month < range.firstMonth || month > range.lastMonth) {
    throw new RoutineError(RoutineErrorCode.MONTH_OUT_OF_RANGE, 'The month is out of range');
  }
}
export function historyWindow(input: {
  archivedAt: Date | null;
  routineArchivedAt: Date | null;
  scheduleChangedOn: null | string;
  startDate: string;
  timeZone: string;
  today: string;
}): HistoryWindow {
  const { scheduleChangedOn, startDate, timeZone, today } = input;
  const archivedOn = earlier(
    input.archivedAt ? dayIn(timeZone, input.archivedAt) : null,
    input.routineArchivedAt ? dayIn(timeZone, input.routineArchivedAt) : null,
  );
  const countFrom =
    scheduleChangedOn !== null && scheduleChangedOn > startDate ? scheduleChangedOn : startDate;
  const countUntil = archivedOn !== null && archivedOn < today ? archivedOn : today;
  const lookbackStart = addDays(addMonths(countUntil, -HISTORY_LOOKBACK_MONTHS), 1);

  return {
    archivedOn,
    countFrom,
    countUntil,
    lookbackStart,
    lowerBound: countFrom > lookbackStart ? countFrom : lookbackStart,
    lowerBoundIsLookback: lookbackStart > countFrom,
  };
}
// Spec 182 FR 12: the month arrows stop at the first month of the lookback or the task, and at the current (or archive) month.
export function monthRange(input: { countUntil: string; startDate: string }): MonthRange {
  const bound = addMonths(input.countUntil, -HISTORY_LOOKBACK_MONTHS);
  const first = input.startDate > bound ? input.startDate : bound;

  return { firstMonth: monthOf(first), lastMonth: monthOf(input.countUntil) };
}
// Spec 182 FR 9: the first day of a period, never before `countFrom`; `cutByCountFrom` tells the label to say "since".
export function historyPeriodStart(
  key: HistoryPeriod,
  window: HistoryWindow,
): { cutByCountFrom: boolean; from: string } {
  const nominal =
    key === HistoryPeriod.M12
      ? window.lookbackStart
      : addDays(window.countUntil, -(key === HistoryPeriod.D30 ? 29 : 89));

  return nominal < window.countFrom
    ? { cutByCountFrom: true, from: window.countFrom }
    : { cutByCountFrom: false, from: nominal };
}
