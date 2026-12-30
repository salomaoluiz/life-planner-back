import { addDays, daysBetween } from '@routine/domain/service/LocalDay';
import { countedOutcomes } from '@routine/domain/service/TaskOccurrenceOutcomes';
import {
  CLOCK,
  daily,
  done,
  goal,
  skipped,
  trash,
  windowOf,
} from '@routine/domain/service/TaskOccurrenceOutcomes/fixtures';

import { streakAndRecord, weekOutcomes } from './index';

function numbers(task: ReturnType<typeof daily>, marks: ReturnType<typeof span>, today?: string) {
  const window = windowOf(task, { today });
  const clock = today ? { minutes: 600, today } : CLOCK;
  const outcomes = countedOutcomes({ clock, marks, task, window });

  return streakAndRecord({ outcomes, window });
}
function span(from: string, to: string) {
  const marks = [];

  for (let day = from; day <= to; day = addDays(day, 1)) {
    marks.push(done(day));
  }

  return marks;
}

describe('TaskStreak', () => {
  it('SHOULD count the done dates after the last miss', () => {
    const task = trash();
    const marks = [done('2026-12-16'), done('2026-12-18'), done('2026-12-21'), done('2026-12-23')];
    const window = windowOf(task);
    const { streak } = streakAndRecord({
      outcomes: countedOutcomes({ clock: CLOCK, marks, task, window }),
      window,
    });

    expect(streak).toEqual({ brokenOn: null, capped: false, current: 4, since: '2026-12-16' });
  });

  it('SHOULD pass over a skipped date and an overdue one that is not missed yet', () => {
    const task = daily({ startDate: '2026-12-15' });
    const marks = [
      done('2026-12-15'),
      skipped('2026-12-16'),
      done('2026-12-17'),
      done('2026-12-18'),
    ];
    const withToday = [...marks, ...span('2026-12-19', '2026-12-22'), done('2026-12-23')];
    const { streak } = numbers(task, withToday);

    expect(streak.current).toBe(8);
    expect(streak.since).toBe('2026-12-15');
  });

  it('SHOULD answer 0 and the date when the newest closed date is MISSED', () => {
    const task = daily({ startDate: '2026-12-15' });
    const { streak } = numbers(task, span('2026-12-15', '2026-12-20'));

    // 21, 22 unmarked and missed (the next due date arrived), 23 missed; 24 still open.
    expect(streak.current).toBe(0);
    expect(streak.brokenOn).toBe('2026-12-23');
    expect(streak.since).toBeNull();
  });

  it('SHOULD add a future due date done ahead on top', () => {
    const task = trash();
    const marks = [done('2026-12-21'), done('2026-12-23'), done('2026-12-28', '2026-12-24')];
    const { streak } = numbers(task, marks);

    expect(streak.current).toBe(3);
  });

  it('SHOULD cap a daily task done for 13 months at the 12 month lookback', () => {
    const task = daily({ startDate: '2025-11-01' });
    const { record, streak } = numbers(task, span('2025-11-01', '2026-12-23'));
    const length = daysBetween('2025-12-25', '2026-12-23') + 1;

    expect(streak).toMatchObject({ capped: true, current: length, since: '2025-12-25' });
    expect(record).toMatchObject({ capped: true, length });
  });

  it('SHOULD NOT cap a young task that walks to its count-from day', () => {
    const task = daily({ startDate: '2026-12-20' });
    const { record, streak } = numbers(task, span('2026-12-20', '2026-12-23'));

    expect(streak).toMatchObject({ capped: false, current: 4 });
    expect(record.capped).toBe(false);
  });

  it('SHOULD keep the longest run as the record AND the current one apart', () => {
    const task = daily({ startDate: '2026-11-20' });
    const marks = [
      ...span('2026-11-20', '2026-12-03'),
      ...span('2026-12-05', '2026-12-07'),
      ...span('2026-12-20', '2026-12-23'),
    ];
    const { record, streak } = numbers(task, marks);

    expect(record).toEqual({ capped: false, from: '2026-11-20', length: 14, to: '2026-12-03' });
    expect(streak.current).toBe(4);
  });

  it('SHOULD prefer the most recent run on a tie', () => {
    const task = daily({ startDate: '2026-12-10' });
    const marks = [...span('2026-12-10', '2026-12-13'), ...span('2026-12-20', '2026-12-23')];
    const { record } = numbers(task, marks);

    expect(record).toMatchObject({ from: '2026-12-20', length: 4, to: '2026-12-23' });
  });

  it('SHOULD make the record equal the current streak when it is the longest', () => {
    const task = daily({ startDate: '2026-12-15' });
    const { record, streak } = numbers(task, span('2026-12-15', '2026-12-23'));

    expect(record).toMatchObject({ from: '2026-12-15', length: streak.current, to: '2026-12-23' });
  });

  describe('TIMES_PER_WEEK weeks', () => {
    const task = goal(3);
    function week(from: string, count: number) {
      return Array.from({ length: count }, (_, index) => done(addDays(from, index)));
    }

    function weeklyNumbers(marks: ReturnType<typeof week>, taskOverride = task) {
      const window = windowOf(taskOverride);
      const weeks = weekOutcomes({ marks, task: taskOverride, window });

      return { ...streakAndRecord({ outcomes: weeks, window }), weeks };
    }

    it('SHOULD count the weeks on goal AND the current week when on goal', () => {
      const { streak, weeks } = weeklyNumbers([
        ...week('2026-12-07', 2),
        ...week('2026-12-14', 3),
        ...week('2026-12-21', 3),
      ]);

      expect(streak.current).toBe(2);
      expect(weeks[weeks.length - 1]).toMatchObject({
        date: '2026-12-21',
        done: 3,
        sunday: '2026-12-27',
      });
    });

    it('SHOULD pass over the current week when it is not on goal yet', () => {
      const { streak } = weeklyNumbers([...week('2026-12-14', 3), ...week('2026-12-21', 1)]);

      expect(streak.current).toBe(1);
    });

    it('SHOULD break on an ended week below the goal even with skips', () => {
      const { streak } = weeklyNumbers([
        ...week('2026-12-14', 2),
        skipped('2026-12-16'),
        ...week('2026-12-21', 3),
      ]);

      expect(streak).toMatchObject({ brokenOn: null, current: 1 });
    });

    it('SHOULD ignore a week that starts before the count-from day unless it starts on it', () => {
      const wednesday = weekOutcomes({
        marks: [],
        task: goal(3, { startDate: '2026-12-09' }),
        window: windowOf(goal(3, { startDate: '2026-12-09' })),
      });
      const monday = weekOutcomes({
        marks: [],
        task: goal(3, { startDate: '2026-12-07' }),
        window: windowOf(goal(3, { startDate: '2026-12-07' })),
      });

      expect(wednesday.map((entry) => entry.date)).toEqual(['2026-12-14', '2026-12-21']);
      expect(monday.map((entry) => entry.date)).toEqual(['2026-12-07', '2026-12-14', '2026-12-21']);
    });

    it('SHOULD drop a week that ends after the end date', () => {
      const limited = goal(3, { endDate: '2026-12-20' });
      const weeks = weekOutcomes({ marks: [], task: limited, window: windowOf(limited) });

      expect(weeks[weeks.length - 1].date).toBe('2026-12-14');
    });
  });

  it('SHOULD give no week outcomes for a task without a weekly goal', () => {
    const task = daily();

    expect(weekOutcomes({ marks: [], task, window: windowOf(task) })).toEqual([]);
  });
});
