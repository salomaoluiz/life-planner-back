import { RecurrenceUnit, RoutineScheduleMode } from '@routine/domain/enum';
import {
  countDueBetween,
  dueDatesBetween,
  firstDueOnOrAfter,
  isDueOn,
  nextDueAfter,
} from '@routine/domain/service/RoutineSchedule';

import { doneMark, floatingFrequency, floatingTask, skippedMark } from './fixtures';
import {
  anchorOf,
  asCalendar,
  attach,
  nextAfterMark,
  onlyOpenDate,
  openDate,
  openDateOf,
  projectedDates,
} from './index';

const MONTH_X3 = floatingFrequency(RecurrenceUnit.MONTH, 3);

describe('openDate', () => {
  it.each([
    [
      'no anchor: the start date',
      { frequency: MONTH_X3, startDate: '2026-12-24' },
      null,
      '2026-12-24',
    ],
    [
      'last done before + 3 months',
      { frequency: MONTH_X3, startDate: '2026-08-12' },
      '2026-08-12',
      '2026-11-12',
    ],
    [
      'anchor + 3 months',
      { frequency: MONTH_X3, startDate: '2026-08-12' },
      '2026-12-24',
      '2027-03-24',
    ],
    [
      'day 30 into a short month',
      { frequency: MONTH_X3, startDate: '2026-08-12' },
      '2026-11-30',
      '2027-02-28',
    ],
    [
      '29 Feb + 1 year',
      { frequency: floatingFrequency(RecurrenceUnit.YEAR, 1), startDate: '2026-01-01' },
      '2028-02-29',
      '2029-02-28',
    ],
    [
      'WEEK x2 is +14 days',
      { frequency: floatingFrequency(RecurrenceUnit.WEEK, 2), startDate: '2026-01-01' },
      '2026-12-24',
      '2027-01-07',
    ],
    [
      'DAY x45',
      { frequency: floatingFrequency(RecurrenceUnit.DAY, 45), startDate: '2026-01-01' },
      '2026-12-24',
      '2027-02-07',
    ],
    [
      'clamps to the start date',
      { frequency: MONTH_X3, startDate: '2027-06-01' },
      '2026-12-24',
      '2027-06-01',
    ],
  ])('SHOULD compute: %s', (_name, task, anchor, expected) => {
    expect(openDate({ ...task, endDate: null }, anchor)).toBe(expected);
  });

  it('SHOULD return null after the end date', () => {
    expect(
      openDate(
        { endDate: '2027-03-01', frequency: MONTH_X3, startDate: '2026-08-12' },
        '2026-12-24',
      ),
    ).toBeNull();
  });
});

describe('attach', () => {
  it('SHOULD return a CALENDAR task as the same object', () => {
    const task = floatingTask({ scheduleMode: RoutineScheduleMode.CALENDAR });

    expect(attach(task, [doneMark('2026-11-12')])).toBe(task);
  });

  it('SHOULD anchor on the LATEST mark by due date whatever the order', () => {
    const task = attach(floatingTask(), [
      doneMark('2027-03-24', '2027-03-24', 2),
      doneMark('2026-12-24'),
    ]);

    expect(task.floating?.anchor).toBe('2027-03-24');
    expect(task.floating?.closedSinceRotation).toBe(2);
    expect([...(task.floating?.markDates ?? [])].sort()).toEqual(['2026-12-24', '2027-03-24']);
  });

  it('SHOULD anchor on the last done before without marks', () => {
    const task = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), []);

    expect(task.floating?.anchor).toBe('2026-08-12');
    expect(openDateOf(task)).toBe('2026-11-12');
  });

  it('SHOULD anchor a skip on its due date (AC 200)', () => {
    const task = attach(floatingTask(), [doneMark('2026-12-24'), skippedMark('2027-03-24')]);

    expect(openDateOf(task)).toBe('2027-06-24');
  });

  it('SHOULD anchor a done-ahead mark on the day it was done', () => {
    const task = attach(floatingTask(), [doneMark('2026-12-24', '2026-12-20')]);

    expect(openDateOf(task)).toBe('2027-03-20');
  });
});

describe('anchorOf and nextAfterMark', () => {
  it('SHOULD read the done day and the due day of a skip', () => {
    expect(anchorOf(doneMark('2026-12-24', '2026-12-26'), null)).toBe('2026-12-26');
    expect(anchorOf(skippedMark('2026-12-24'), null)).toBe('2026-12-24');
    expect(anchorOf(null, '2026-08-12')).toBe('2026-08-12');
  });

  it('SHOULD add the interval to the done day', () => {
    expect(nextAfterMark(floatingTask(), { doneOn: '2026-12-24' })).toBe('2027-03-24');
  });
});

describe('schedule functions on a floating task', () => {
  const task = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), []);

  it('SHOULD be due on the open date (42 days late) and the projected dates only', () => {
    expect(isDueOn(task, '2026-11-12')).toBe(true);
    expect(isDueOn(task, '2027-02-12')).toBe(true);
    expect(isDueOn(task, '2027-05-12')).toBe(true);
    expect(isDueOn(task, '2026-12-24')).toBe(false);
    expect(isDueOn(task, '2026-10-12')).toBe(false);
  });

  it('SHOULD list the projected dates in ascending order', () => {
    expect(dueDatesBetween(task, '2026-12-01', '2027-06-30')).toEqual(['2027-02-12', '2027-05-12']);
    expect(dueDatesBetween(task, '2026-11-12', '2027-02-12')).toEqual(['2026-11-12', '2027-02-12']);
  });

  it('SHOULD keep a loaded mark date due even when it is not projected', () => {
    const marked = attach(floatingTask(), [doneMark('2026-12-24', '2026-12-20')]);

    expect(isDueOn(marked, '2026-12-24')).toBe(true);
    expect(dueDatesBetween(marked, '2026-12-01', '2027-03-31')).toEqual([
      '2026-12-24',
      '2027-03-20',
    ]);
  });

  it('SHOULD never answer before the start date nor after the end date', () => {
    const ended = attach(floatingTask({ endDate: '2027-03-01', lastDoneBefore: '2026-08-12' }), []);

    expect(dueDatesBetween(ended, '2026-01-01', '2028-01-01')).toEqual([
      '2026-11-12',
      '2027-02-12',
    ]);
    expect(isDueOn(ended, '2027-05-12')).toBe(false);
  });

  it('SHOULD list the projected dates', () => {
    expect(projectedDates(task, 3)).toEqual(['2026-11-12', '2027-02-12', '2027-05-12']);
    expect(projectedDates(task, 2, '2026-12-01')).toEqual(['2027-02-12', '2027-05-12']);
  });

  it('SHOULD agree between the five functions for 200 seeded random windows', () => {
    let seed = 20_261_224;
    function next(max: number): number {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;

      return seed % max;
    }
    function day(offset: number): string {
      return new Date(Date.UTC(2026, 6, 1) + offset * 86_400_000).toISOString().slice(0, 10);
    }
    const tasks = [
      task,
      attach(floatingTask({ frequency: floatingFrequency(RecurrenceUnit.WEEK, 2) }), [
        doneMark('2026-12-10', '2026-12-12'),
      ]),
      attach(
        floatingTask({
          frequency: floatingFrequency(RecurrenceUnit.DAY, 9),
          startDate: '2026-09-01',
        }),
        [],
      ),
    ];

    for (let index = 0; index < 200; index += 1) {
      const subject = tasks[index % tasks.length];
      const from = day(next(500));
      const to = day(next(500) + 0);
      const [first, last] = from <= to ? [from, to] : [to, from];
      const dates = dueDatesBetween(subject, first, last);
      const after = new Date(Date.parse(`${last}T00:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10);

      expect(countDueBetween(subject, first, after)).toBe(dates.length);
      expect(firstDueOnOrAfter(subject, first)).toBe(dates[0] ?? firstDueOnOrAfter(subject, first));
      expect(dates.every((value) => isDueOn(subject, value))).toBe(true);

      if (dates.length > 0) {
        expect(nextDueAfter(subject, dates[0])).toBe(dates[1] ?? nextDueAfter(subject, dates[0]));
        expect(firstDueOnOrAfter(subject, first)).toBe(dates[0]);
      }
    }
  });
});

describe('asCalendar, onlyOpenDate and projectedDates', () => {
  it('SHOULD keep the weekday of the open date for a week interval AND leave other frequencies as they are', () => {
    const week = floatingFrequency(RecurrenceUnit.WEEK, 2);

    expect(asCalendar(week, '2026-12-24')).toEqual({ ...week, weekdays: [4] });
    expect(asCalendar(MONTH_X3, '2026-12-24')).toBe(MONTH_X3);
  });

  it('SHOULD keep every date of a task that is not attached AND only the open date of an attached one', () => {
    const calendar = floatingTask({ scheduleMode: RoutineScheduleMode.CALENDAR });
    const attached = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), []);

    expect(onlyOpenDate(calendar, ['2026-11-12', '2027-02-12'])).toEqual([
      '2026-11-12',
      '2027-02-12',
    ]);
    expect(onlyOpenDate(attached, ['2026-11-12', '2027-02-12'])).toEqual(['2026-11-12']);
  });

  it('SHOULD answer no dates WHEN there is no open date AND skip dates before `from`', () => {
    const ended = attach(floatingTask({ endDate: '2026-08-01', lastDoneBefore: '2026-08-12' }), []);
    const task = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), []);

    expect(projectedDates(ended, 3)).toEqual([]);
    expect(projectedDates(task, 2, '2027-01-01')).toEqual(['2027-02-12', '2027-05-12']);
    expect(
      projectedDates(
        attach(floatingTask({ endDate: '2027-03-01', lastDoneBefore: '2026-08-12' }), []),
        5,
      ),
    ).toEqual(['2026-11-12', '2027-02-12']);
  });
});
