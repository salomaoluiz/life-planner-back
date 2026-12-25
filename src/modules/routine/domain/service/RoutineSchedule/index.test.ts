import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';

import { SCHEDULE_FIXTURES } from './fixtures';
import {
  averagePerDay,
  countDueBetween,
  dueDatesBetween,
  firstDueOnOrAfter,
  isDueOn,
  isoWeekday,
  nextDueAfter,
  ScheduledTask,
  weekTarget,
} from './index';

describe('RoutineSchedule', () => {
  it.each(SCHEDULE_FIXTURES)('SHOULD list the due dates: $name', ({ expected, from, task, to }) => {
    expect(dueDatesBetween(task, from, to)).toEqual(expected);
  });

  it('SHOULD never be due before the start date', () => {
    const { task } = SCHEDULE_FIXTURES[0];

    expect(isDueOn(task, '2026-12-18')).toBe(false);
    expect(isDueOn(task, '2026-12-21')).toBe(true);
  });

  it('SHOULD never be due after the end date', () => {
    const { task } = SCHEDULE_FIXTURES[6];

    expect(isDueOn(task, '2026-12-24')).toBe(false);
  });

  it('SHOULD answer the weekday as ISO (Sunday is 7)', () => {
    expect(isoWeekday('2026-12-21')).toBe(1);
    expect(isoWeekday('2026-12-27')).toBe(7);
  });

  it('SHOULD answer the weekly target only for TIMES_PER_WEEK', () => {
    expect(weekTarget(SCHEDULE_FIXTURES[7].task)).toBe(2);
    expect(weekTarget(SCHEDULE_FIXTURES[0].task)).toBeNull();
    expect(SCHEDULE_FIXTURES[7].task.frequency.kind).toBe(RoutineFrequencyKind.TIMES_PER_WEEK);
  });

  it('SHOULD not be due on the days of a skipped month interval', () => {
    const task = {
      endDate: null,
      frequency: {
        interval: 3,
        kind: RoutineFrequencyKind.INTERVAL as const,
        unit: RecurrenceUnit.MONTH as const,
      },
      startDate: '2026-01-15',
    };

    expect(isDueOn(task, '2026-02-15')).toBe(false);
    expect(isDueOn(task, '2026-04-15')).toBe(true);
  });

  describe('countDueBetween', () => {
    function interval(
      unit: RecurrenceUnit,
      amount: number,
      startDate: string,
      weekdays?: number[],
      endDate: null | string = null,
    ): ScheduledTask {
      return {
        endDate,
        frequency:
          unit === RecurrenceUnit.WEEK
            ? {
                interval: amount,
                kind: RoutineFrequencyKind.INTERVAL,
                unit,
                weekdays: weekdays ?? [1],
              }
            : { interval: amount, kind: RoutineFrequencyKind.INTERVAL, unit },
        startDate,
      };
    }
    const tasks: Record<string, ScheduledTask> = {
      'DAY x1': interval(RecurrenceUnit.DAY, 1, '2026-12-21'),
      'DAY x3': interval(RecurrenceUnit.DAY, 3, '2026-12-21'),
      'DAY x3 with an end date': interval(
        RecurrenceUnit.DAY,
        3,
        '2026-12-21',
        undefined,
        '2027-02-10',
      ),
      'MONTH x1 day 31': interval(RecurrenceUnit.MONTH, 1, '2026-01-31'),
      'MONTH x2': interval(RecurrenceUnit.MONTH, 2, '2026-11-15'),
      ONCE: {
        endDate: null,
        frequency: { kind: RoutineFrequencyKind.ONCE },
        startDate: '2027-01-05',
      },
      TIMES_PER_WEEK: {
        endDate: null,
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
        startDate: '2026-12-21',
      },
      'WEEK x1 Mon/Wed/Fri': interval(RecurrenceUnit.WEEK, 1, '2026-12-21', [1, 3, 5]),
      'WEEK x2 Mon/Wed/Fri': interval(RecurrenceUnit.WEEK, 2, '2026-12-23', [1, 3, 5]),
      'WEEK x3 Sun': interval(RecurrenceUnit.WEEK, 3, '2026-12-20', [7]),
      'YEAR x1 29 Feb': interval(RecurrenceUnit.YEAR, 1, '2028-02-29'),
    };
    const windows: [string, string][] = [
      ['2026-12-01', '2027-01-01'],
      ['2026-12-21', '2026-12-22'],
      ['2026-12-22', '2027-03-01'],
      ['2027-01-04', '2027-01-05'],
      ['2027-01-01', '2029-04-01'],
      ['2030-05-05', '2031-05-05'],
      ['2026-12-23', '2026-12-23'],
      ['2027-02-01', '2027-01-01'],
    ];

    it.each(Object.keys(tasks))('SHOULD match the day by day count: %s', (name) => {
      for (const [from, to] of windows) {
        const expected = to > from ? dueDatesBetween(tasks[name], from, addDays(to, -1)).length : 0;

        expect({ from, name, to, value: countDueBetween(tasks[name], from, to) }).toEqual({
          from,
          name,
          to,
          value: expected,
        });
      }
    });

    it('SHOULD answer 0 for an empty window', () => {
      expect(countDueBetween(tasks['DAY x1'], '2026-12-25', '2026-12-25')).toBe(0);
    });
  });

  describe('firstDueOnOrAfter / nextDueAfter', () => {
    const weekly = SCHEDULE_FIXTURES[0].task;

    it('SHOULD start at the start date when it is in the future', () => {
      expect(firstDueOnOrAfter(weekly, '2026-01-01')).toBe('2026-12-21');
    });

    it('SHOULD answer today when it is due', () => {
      expect(firstDueOnOrAfter(weekly, '2026-12-23')).toBe('2026-12-23');
    });

    it('SHOULD answer the next due day when today is not due', () => {
      expect(firstDueOnOrAfter(weekly, '2026-12-24')).toBe('2026-12-25');
      expect(nextDueAfter(weekly, '2026-12-23')).toBe('2026-12-25');
    });

    it('SHOULD answer null once the task ended', () => {
      expect(firstDueOnOrAfter(SCHEDULE_FIXTURES[6].task, '2026-12-24')).toBeNull();
    });

    it('SHOULD answer null for TIMES_PER_WEEK (the caller handles it)', () => {
      expect(firstDueOnOrAfter(SCHEDULE_FIXTURES[7].task, '2026-12-24')).toBeNull();
    });
  });
});

describe('RoutineSchedule.averagePerDay', () => {
  function interval(unit: RecurrenceUnit, every: number, weekdays?: number[]) {
    return {
      frequency:
        unit === RecurrenceUnit.WEEK
          ? { interval: every, kind: RoutineFrequencyKind.INTERVAL, unit, weekdays: weekdays ?? [] }
          : { interval: every, kind: RoutineFrequencyKind.INTERVAL, unit },
    } as Pick<ScheduledTask, 'frequency'>;
  }

  it.each([
    ['DAY x1', interval(RecurrenceUnit.DAY, 1), 1],
    ['DAY x3', interval(RecurrenceUnit.DAY, 3), 1 / 3],
    ['WEEK x1 Mon/Wed/Fri', interval(RecurrenceUnit.WEEK, 1, [1, 3, 5]), 3 / 7],
    ['WEEK x2 Monday', interval(RecurrenceUnit.WEEK, 2, [1]), 1 / 14],
    ['WEEK x2 floating', interval(RecurrenceUnit.WEEK, 2), 1 / 14],
    ['MONTH x1', interval(RecurrenceUnit.MONTH, 1), 1 / 30.4375],
    ['MONTH x3 (from last done)', interval(RecurrenceUnit.MONTH, 3), 1 / 91.3125],
    ['YEAR x1', interval(RecurrenceUnit.YEAR, 1), 1 / 365.25],
    [
      'TIMES_PER_WEEK 3',
      { frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 } },
      3 / 7,
    ],
    ['ONCE', { frequency: { kind: RoutineFrequencyKind.ONCE } }, 0],
  ] as [string, Pick<ScheduledTask, 'frequency'>, number][])(
    'SHOULD answer %s',
    (_name, task, expected) => {
      expect(averagePerDay(task)).toBeCloseTo(expected, 10);
    },
  );
});
