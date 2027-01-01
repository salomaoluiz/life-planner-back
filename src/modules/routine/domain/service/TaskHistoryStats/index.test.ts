import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { HistoryPeriod, RoutineFrequencyKind, RoutineMarkStatus } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import {
  CLOCK,
  daily,
  goal,
  windowOf,
} from '@routine/domain/service/TaskOccurrenceOutcomes/fixtures';

import { buildTaskStats, summarize } from './index';

function entity(
  dueDate: string,
  overrides: Partial<RoutineTaskMarkEntity> = {},
): RoutineTaskMarkEntity {
  return {
    doneById: 'u1',
    doneOn: dueDate,
    dueDate,
    expenseRowId: null,
    id: `m-${dueDate}`,
    markedAt: new Date('2026-12-20T10:00:00.000Z'),
    markedById: 'u1',
    note: null,
    points: null,
    skipReason: null,
    skipReasonKey: null,
    status: RoutineMarkStatus.DONE,
    stockGestureId: null,
    taskId: 'task-1',
    turnUserId: null,
    weight: null,
    ...overrides,
  };
}
function span(from: string, to: string): RoutineTaskMarkEntity[] {
  const marks = [];

  for (let day = from; day <= to; day = addDays(day, 1)) {
    marks.push(entity(day));
  }

  return marks;
}

describe('TaskHistoryStats', () => {
  const task = daily({ startDate: '2026-12-01' });
  // Dec 5 missed; Dec 1..4 and 6..23 done except 10..11 skipped.
  const marks = [
    ...span('2026-12-01', '2026-12-04'),
    ...span('2026-12-06', '2026-12-09'),
    entity('2026-12-10', { status: RoutineMarkStatus.SKIPPED }),
    entity('2026-12-11', { status: RoutineMarkStatus.SKIPPED }),
    ...span('2026-12-12', '2026-12-23'),
  ];
  const window = windowOf(task);

  it('SHOULD return null for a ONCE task', () => {
    const once = daily({ frequency: { kind: RoutineFrequencyKind.ONCE } });

    expect(
      buildTaskStats({
        clock: CLOCK,
        marks: [],
        task: once,
        window: windowOf(once),
        withDoers: true,
      }),
    ).toBeNull();
    expect(summarize({ clock: CLOCK, marks: [], task: once, window: windowOf(once) })).toBeNull();
  });

  it('SHOULD compose the streak, record, period, doers AND closed times', () => {
    const stats = buildTaskStats({ clock: CLOCK, marks, task, window, withDoers: true });

    expect(stats).toMatchObject({
      closedInLookback: 23,
      coveredCount: 0,
      doers: [{ count: 20, userId: 'u1' }],
      period: { done: 20, key: '30D', missed: 1, rate: 95, skipped: 2 },
      record: { from: '2026-12-06', length: 16, to: '2026-12-23' },
      streak: { brokenOn: null, capped: false, current: 16, since: '2026-12-06' },
    });
  });

  it('SHOULD leave the doers null for a personal routine', () => {
    const stats = buildTaskStats({ clock: CLOCK, marks, task, window, withDoers: false });

    expect(stats).toMatchObject({ coveredCount: null, doers: null });
  });

  it('SHOULD give the detail summary the same streak and 30 day rate as the history', () => {
    const stats = buildTaskStats({
      clock: CLOCK,
      key: HistoryPeriod.D90,
      marks,
      task,
      window,
      withDoers: false,
    });
    const summary = summarize({ clock: CLOCK, marks, task, window });

    expect(summary).toEqual({
      rate30: 95,
      streak: stats?.streak.current,
      streakCapped: stats?.streak.capped,
    });
  });

  it('SHOULD count weeks for a TIMES_PER_WEEK task', () => {
    const weekly = goal(2, { startDate: '2026-12-07' });
    const stats = buildTaskStats({
      clock: CLOCK,
      marks: [
        entity('2026-12-14'),
        entity('2026-12-15'),
        entity('2026-12-21'),
        entity('2026-12-22'),
      ],
      task: weekly,
      window: windowOf(weekly),
      withDoers: false,
    });

    expect(stats).toMatchObject({
      closedInLookback: 3,
      period: { done: 2, missed: 1, unit: 'WEEK' },
      streak: { current: 2 },
    });
  });
});
