import { HistoryPeriod, OccurrenceStateValue } from '@routine/domain/enum';
import { Outcome } from '@routine/domain/service/TaskOccurrenceOutcomes';
import {
  CLOCK,
  daily,
  done,
  goal,
  windowOf,
} from '@routine/domain/service/TaskOccurrenceOutcomes/fixtures';
import { weekOutcomes } from '@routine/domain/service/TaskStreak';

import { completion, roundRate } from './index';

function outcome(date: string, state: OccurrenceStateValue, ahead = false): Outcome {
  return {
    ahead,
    closed: state !== OccurrenceStateValue.PENDING && state !== OccurrenceStateValue.OVERDUE,
    date,
    state,
  };
}
const old = daily({ startDate: '2025-01-01' });

describe('TaskCompletion', () => {
  it('SHOULD round half up', () => {
    expect(roundRate(1, 2)).toBe(33);
    expect(roundRate(2, 1)).toBe(67);
    expect(roundRate(5, 3)).toBe(63);
    expect(roundRate(11, 1)).toBe(92);
    expect(roundRate(0, 0)).toBeNull();
    expect(roundRate(0, 3)).toBe(0);
  });

  it('SHOULD count 11 done, 1 skipped and 1 missed as 92%', () => {
    const states = [
      ...Array.from({ length: 11 }, () => OccurrenceStateValue.DONE),
      OccurrenceStateValue.SKIPPED,
      OccurrenceStateValue.MISSED,
    ];
    const outcomes = states.map((state, index) =>
      outcome(`2026-12-${String(10 + index).padStart(2, '0')}`, state),
    );
    const result = completion({
      key: HistoryPeriod.D30,
      outcomes,
      task: old,
      weeks: [],
      window: windowOf(old),
    });

    expect(result).toMatchObject({
      cutByCountFrom: false,
      done: 11,
      from: '2026-11-25',
      missed: 1,
      rate: 92,
      skipped: 1,
      to: '2026-12-24',
      unit: 'OCCURRENCE',
    });
  });

  it('SHOULD answer a null rate without closed done or missed times', () => {
    const result = completion({
      key: HistoryPeriod.D30,
      outcomes: [outcome('2026-12-20', OccurrenceStateValue.SKIPPED)],
      task: old,
      weeks: [],
      window: windowOf(old),
    });

    expect(result).toMatchObject({ done: 0, missed: 0, rate: null, skipped: 1 });
  });

  it('SHOULD cut the period at the count-from day of a young task', () => {
    const task = daily({ startDate: '2026-12-18' });
    const result = completion({
      key: HistoryPeriod.D90,
      outcomes: [outcome('2026-12-18', OccurrenceStateValue.DONE)],
      task,
      weeks: [],
      window: windowOf(task),
    });

    expect(result).toMatchObject({ cutByCountFrom: true, from: '2026-12-18' });
  });

  it('SHOULD leave a future due date done ahead out of the period', () => {
    const result = completion({
      key: HistoryPeriod.D30,
      outcomes: [
        outcome('2026-12-23', OccurrenceStateValue.DONE),
        outcome('2026-12-28', OccurrenceStateValue.DONE, true),
      ],
      task: old,
      weeks: [],
      window: windowOf(old),
    });

    expect(result.done).toBe(1);
  });

  it('SHOULD split the periods by their start day', () => {
    const outcomes = [
      outcome('2026-11-01', OccurrenceStateValue.MISSED),
      outcome('2026-12-20', OccurrenceStateValue.DONE),
    ];
    const window = windowOf(old);
    function rate(key: HistoryPeriod): null | number {
      return completion({ key, outcomes, task: old, weeks: [], window }).rate;
    }

    expect(rate(HistoryPeriod.D30)).toBe(100);
    expect(rate(HistoryPeriod.D90)).toBe(50);
    expect(rate(HistoryPeriod.M12)).toBe(50);
  });

  it('SHOULD count weeks for TIMES_PER_WEEK: ended weeks in the period plus the current week on goal', () => {
    const task = goal(2, { startDate: '2026-11-30' });
    const marks = [done('2026-12-07'), done('2026-12-08'), done('2026-12-21'), done('2026-12-22')];
    const window = windowOf(task);
    const weeks = weekOutcomes({ marks, task, window });
    const result = completion({ key: HistoryPeriod.D30, outcomes: [], task, weeks, window });

    // Nov 30 and Dec 14 missed, Dec 7 done, Dec 21 (current) on goal.
    expect(result).toMatchObject({ done: 2, missed: 2, rate: 50, skipped: 0, unit: 'WEEK' });
    expect(CLOCK.today).toBe('2026-12-24');
  });
});
