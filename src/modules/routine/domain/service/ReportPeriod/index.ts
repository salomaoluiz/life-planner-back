import { REPORT_LOOKBACK_MONTHS, ReportKind, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  addDays,
  addMonths,
  monthBounds,
  monthOf,
  weekBounds,
} from '@routine/domain/service/LocalDay';

// Spec 183: the Monday-to-Sunday week or the calendar month a report covers.
export interface ReportPeriod {
  // The last day that counts: `end`, or today in the current period.
  countUntil: string;
  current: boolean;
  end: string;
  kind: ReportKind;
  previous: { end: string; start: string };
  // The first and last `start` a request may ask for (12 months back up to the current period).
  range: { first: string; last: string };
  start: string;
}
export interface PeriodBucket {
  from: string;
  to: string;
}

// The period of the kind that contains `date`.
export function periodOf(kind: ReportKind, date: string): { end: string; start: string } {
  if (kind === ReportKind.WEEK) {
    const week = weekBounds(date);

    return { end: week.to, start: week.from };
  }

  const month = monthBounds(monthOf(date));

  return { end: month.to, start: month.from };
}
// The period right before the one that starts on `start`.
export function previousPeriod(kind: ReportKind, start: string): { end: string; start: string } {
  return periodOf(kind, addDays(start, -1));
}
export function sundayOfWeek(monday: string): string {
  return addDays(monday, 6);
}
export function belongsTo(period: Pick<ReportPeriod, 'end' | 'start'>, date: string): boolean {
  return date >= period.start && date <= period.end;
}
// Spec 183 decision 13: 7 day buckets of a week; for a month the buckets split at the Mondays and at the month edges.
export function periodBuckets(
  period: Pick<ReportPeriod, 'end' | 'kind' | 'start'>,
): PeriodBucket[] {
  if (period.kind === ReportKind.WEEK) {
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(period.start, index);

      return { from: day, to: day };
    });
  }

  const buckets: PeriodBucket[] = [];
  let from = period.start;

  while (from <= period.end) {
    const sunday = weekBounds(from).to;
    const to = sunday < period.end ? sunday : period.end;

    buckets.push({ from, to });
    from = addDays(to, 1);
  }

  return buckets;
}
export function reportPeriod(input: {
  kind: ReportKind;
  start?: string;
  today: string;
}): ReportPeriod {
  const { kind, today } = input;
  const currentPeriod = periodOf(kind, today);
  const first = periodOf(kind, addMonths(today, -REPORT_LOOKBACK_MONTHS)).start;
  const last = currentPeriod.start;
  const start = input.start ?? last;
  const aligned = periodOf(kind, start).start === start;

  if (!aligned) {
    throw new RoutineError(
      RoutineErrorCode.PERIOD_START_INVALID,
      kind === ReportKind.WEEK
        ? 'The week must start on a Monday'
        : 'The month must start on the 1st',
    );
  }

  if (start < first || start > last) {
    throw new RoutineError(RoutineErrorCode.PERIOD_OUT_OF_RANGE, 'The period is out of range');
  }

  const { end } = periodOf(kind, start);
  const current = start === last;

  return {
    countUntil: current ? today : end,
    current,
    end,
    kind,
    previous: previousPeriod(kind, start),
    range: { first, last },
    start,
  };
}
