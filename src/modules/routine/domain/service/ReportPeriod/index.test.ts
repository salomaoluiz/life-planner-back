import { ReportKind, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';

import {
  belongsTo,
  periodBuckets,
  periodOf,
  previousPeriod,
  reportPeriod,
  sundayOfWeek,
} from './index';

const today = '2026-12-24';

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof RoutineError ? error.code : 'OTHER';
  }

  return undefined;
}

describe('reportPeriod', () => {
  it('SHOULD default the week to the current one counting until today', () => {
    expect(reportPeriod({ kind: ReportKind.WEEK, today })).toEqual({
      countUntil: '2026-12-24',
      current: true,
      end: '2026-12-27',
      kind: 'WEEK',
      previous: { end: '2026-12-20', start: '2026-12-14' },
      range: { first: '2025-12-22', last: '2026-12-21' },
      start: '2026-12-21',
    });
  });

  it('SHOULD default the month to the current one with the 12 month range', () => {
    const period = reportPeriod({ kind: ReportKind.MONTH, today });

    expect(period).toMatchObject({
      end: '2026-12-31',
      previous: { end: '2026-11-30', start: '2026-11-01' },
      range: { first: '2025-12-01', last: '2026-12-01' },
      start: '2026-12-01',
    });
  });

  it('SHOULD count a past period until its end', () => {
    const period = reportPeriod({ kind: ReportKind.MONTH, start: '2026-11-01', today });

    expect(period).toMatchObject({ countUntil: '2026-11-30', current: false });
  });

  it('SHOULD give February as the previous month of March', () => {
    expect(previousPeriod(ReportKind.MONTH, '2026-03-01')).toEqual({
      end: '2026-02-28',
      start: '2026-02-01',
    });
  });

  it('SHOULD refuse a week that is not a Monday AND a month that is not the 1st', () => {
    expect(codeOf(() => reportPeriod({ kind: ReportKind.WEEK, start: '2026-12-22', today }))).toBe(
      RoutineErrorCode.PERIOD_START_INVALID,
    );
    expect(codeOf(() => reportPeriod({ kind: ReportKind.MONTH, start: '2026-12-02', today }))).toBe(
      RoutineErrorCode.PERIOD_START_INVALID,
    );
  });

  it('SHOULD refuse a period before the range or after the current one', () => {
    expect(codeOf(() => reportPeriod({ kind: ReportKind.MONTH, start: '2025-11-01', today }))).toBe(
      RoutineErrorCode.PERIOD_OUT_OF_RANGE,
    );
    expect(codeOf(() => reportPeriod({ kind: ReportKind.MONTH, start: '2027-01-01', today }))).toBe(
      RoutineErrorCode.PERIOD_OUT_OF_RANGE,
    );
    expect(codeOf(() => reportPeriod({ kind: ReportKind.WEEK, start: '2026-12-28', today }))).toBe(
      RoutineErrorCode.PERIOD_OUT_OF_RANGE,
    );
  });

  it('SHOULD accept the first period of the range although its previous is out of range', () => {
    const period = reportPeriod({ kind: ReportKind.MONTH, start: '2025-12-01', today });

    expect(period.previous).toEqual({ end: '2025-11-30', start: '2025-11-01' });
    expect(period.current).toBe(false);
  });
});

describe('periodBuckets', () => {
  it('SHOULD give seven day buckets for a week', () => {
    const buckets = periodBuckets({
      end: '2026-12-27',
      kind: ReportKind.WEEK,
      start: '2026-12-21',
    });

    expect(buckets).toHaveLength(7);
    expect(buckets[0]).toEqual({ from: '2026-12-21', to: '2026-12-21' });
  });

  it('SHOULD split a month starting on a Tuesday at the Mondays', () => {
    expect(
      periodBuckets({ end: '2026-12-31', kind: ReportKind.MONTH, start: '2026-12-01' }),
    ).toEqual([
      { from: '2026-12-01', to: '2026-12-06' },
      { from: '2026-12-07', to: '2026-12-13' },
      { from: '2026-12-14', to: '2026-12-20' },
      { from: '2026-12-21', to: '2026-12-27' },
      { from: '2026-12-28', to: '2026-12-31' },
    ]);
  });

  it('SHOULD give four buckets for a month starting on a Monday AND end mid-week in leap February', () => {
    expect(
      periodBuckets({ end: '2027-02-28', kind: ReportKind.MONTH, start: '2027-02-01' }),
    ).toHaveLength(4);
    expect(
      periodBuckets({ end: '2028-02-29', kind: ReportKind.MONTH, start: '2028-02-01' }).slice(
        -1,
      )[0],
    ).toEqual({ from: '2028-02-28', to: '2028-02-29' });
  });
});

describe('helpers', () => {
  it('SHOULD find the period of a day, the Sunday of a week AND the inclusive membership', () => {
    expect(periodOf(ReportKind.WEEK, '2026-12-24')).toEqual({
      end: '2026-12-27',
      start: '2026-12-21',
    });
    expect(sundayOfWeek('2026-12-21')).toBe('2026-12-27');
    const period = { end: '2026-12-27', start: '2026-12-21' };

    expect(belongsTo(period, '2026-12-21')).toBe(true);
    expect(belongsTo(period, '2026-12-27')).toBe(true);
    expect(belongsTo(period, '2026-12-28')).toBe(false);
  });
});
