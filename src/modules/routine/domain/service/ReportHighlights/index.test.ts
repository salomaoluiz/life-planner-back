import { DayTask } from '@routine/domain/entity/DayTask';
import { ReportMark } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { buildAlerts, closedOccurrences } from '@routine/domain/service/MissedStreak';
import { ReportUnit } from '@routine/domain/service/ReportOccurrences';
import {
  dailyFamilyTask,
  personalDaily,
  REPORT_CLOCK,
  REPORT_TODAY,
  REPORT_ZONE,
  reportMark,
  weeklyTask,
} from '@routine/domain/service/ReportOccurrences/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { alertRuns, mostMissed, topStreaks } from './index';

function days(from: string, to: string): string[] {
  const list: string[] = [];

  for (let day = from; day <= to; day = addDays(day, 1)) {
    list.push(day);
  }

  return list;
}
function doneMarks(
  taskId: string,
  from: string,
  to: string,
  extra: Partial<ReportMark> = {},
): ReportMark[] {
  return days(from, to).map((day) => reportMark(taskId, day, RoutineMarkStatus.DONE, extra));
}
function streaksOf(
  tasks: DayTask[],
  marks: ReportMark[],
  countUntil = REPORT_TODAY,
  current = true,
) {
  return topStreaks({
    clock: REPORT_CLOCK,
    countUntil,
    current,
    marks,
    tasks,
    timeZone: REPORT_ZONE,
  });
}

describe('topStreaks', () => {
  it('SHOULD list a 21 day streak AND leave a 1 long streak out', () => {
    const task = dailyFamilyTask({ name: 'Trash' });
    const other = dailyFamilyTask({ id: 'task-2', name: 'Dishes' });
    const marks = [
      ...doneMarks('task-1', '2026-12-03', '2026-12-23'),
      ...doneMarks('task-2', '2026-12-23', '2026-12-23'),
    ];

    expect(streaksOf([task, other], marks)).toEqual([
      {
        capped: false,
        length: 21,
        name: 'Trash',
        routineId: 'routine-1',
        taskId: 'task-1',
        unit: 'OCCURRENCE',
      },
    ]);
  });

  it('SHOULD order ties by name AND list at most three', () => {
    const tasks = ['D', 'B', 'C', 'A'].map((name, index) =>
      dailyFamilyTask({ id: `t${index}`, name }),
    );
    const marks = tasks.flatMap((task) => doneMarks(task.id, '2026-12-20', '2026-12-23'));

    expect(streaksOf(tasks, marks).map((row) => row.name)).toEqual(['A', 'B', 'C']);
  });

  it('SHOULD read the weeks of a TIMES_PER_WEEK task', () => {
    const task = weeklyTask({ startDate: '2026-11-02' });
    const marks = ['2026-11-30', '2026-12-07', '2026-12-14'].flatMap((monday) =>
      doneMarks('task-1', monday, addDays(monday, 2)),
    );

    expect(streaksOf([task], marks)).toMatchObject([{ length: 3, unit: 'WEEK' }]);
  });

  it('SHOULD stand on the last day of a past period AND break on a later miss for the current one', () => {
    const task = dailyFamilyTask({ startDate: '2026-12-01' });
    const marks = doneMarks('task-1', '2026-12-01', '2026-12-10');

    expect(streaksOf([task], marks, '2026-12-10', false)).toMatchObject([{ length: 10 }]);
    expect(streaksOf([task], marks, '2026-12-24', true)).toEqual([]);
  });

  it('SHOULD read a weekly task one day past the end of a past period', () => {
    const task = weeklyTask({ startDate: '2026-11-02' });
    const marks = ['2026-11-09', '2026-11-16', '2026-11-23'].flatMap((monday) =>
      doneMarks('task-1', monday, addDays(monday, 2)),
    );

    expect(streaksOf([task], marks, '2026-11-29', false)).toMatchObject([
      { length: 3, unit: 'WEEK' },
    ]);
  });

  it('SHOULD leave out an archived task AND flag a streak the lookback cut', () => {
    const archived = dailyFamilyTask({ archivedAt: new Date('2026-12-20T10:00:00.000Z') });
    const task = dailyFamilyTask({ id: 'task-2', startDate: '2025-01-01' });
    const marks = [
      ...doneMarks('task-1', '2026-12-10', '2026-12-19'),
      ...doneMarks('task-2', '2025-12-25', '2026-12-23'),
    ];

    expect(streaksOf([archived], marks)).toEqual([]);
    expect(streaksOf([task], marks)).toMatchObject([{ capped: true, taskId: 'task-2' }]);
  });
});

describe('mostMissed', () => {
  it('SHOULD count the MISSED units by task, by count then name, at most three', () => {
    function unit(taskId: string, outcome: ReportUnit['outcome']): ReportUnit {
      return {
        ahead: false,
        date: '2026-12-21',
        daysEarly: null,
        doneById: null,
        kind: 'OCCURRENCE',
        outcome,
        ownerUserId: null,
        routineId: 'r',
        routineOwner: OwnerType.FAMILY,
        taskId,
      };
    }
    const tasks = new Map(
      ['a', 'b', 'c', 'd'].map((id) => [id, { name: id.toUpperCase(), routineId: 'r' }]),
    );
    const units = [
      unit('a', 'MISSED'),
      unit('b', 'MISSED'),
      unit('b', 'MISSED'),
      unit('c', 'MISSED'),
      unit('d', 'DONE'),
      unit('d', 'MISSED'),
      unit('zz', 'MISSED'),
    ];

    expect(mostMissed(units, tasks).map((row) => `${row.name}:${row.missed}`)).toEqual([
      'B:2',
      'A:1',
      'C:1',
    ]);
  });
});

describe('alertRuns', () => {
  const task = dailyFamilyTask({ name: 'Trash', startDate: '2026-12-01' });
  const members = new Set(['user-a', 'user-b']);
  function runs(
    marks: ReportMark[],
    periodStart = '2026-12-01',
    tasks: DayTask[] = [task],
    memberIds = members,
  ) {
    return alertRuns({
      clock: REPORT_CLOCK,
      countUntil: REPORT_TODAY,
      marks,
      memberIds,
      overrides: new Map(),
      periodStart,
      tasks,
    });
  }

  it('SHOULD agree with the 179 alert on an open run', () => {
    const closed = closedOccurrences({
      clock: REPORT_CLOCK,
      marks: [],
      overrides: new Map(),
      task,
      today: REPORT_TODAY,
    });
    const alerts = buildAlerts({ closed, memberIds: members, taskId: 'task-1' });
    const [run] = runs([]);

    expect(alerts).toHaveLength(1);
    expect(run).toMatchObject({ count: alerts[0].count, endedOn: null, userId: alerts[0].userId });
  });

  it('SHOULD list a run ended by a DONE of someone else with who did it', () => {
    const marks = doneMarks('task-1', '2026-12-04', '2026-12-23', { doneById: 'user-b' });

    expect(runs(marks)).toEqual([
      {
        count: 3,
        endedById: 'user-b',
        endedOn: '2026-12-04',
        endedState: 'DONE',
        from: '2026-12-01',
        name: 'Trash',
        taskId: 'task-1',
        to: '2026-12-03',
        userId: 'user-a',
      },
    ]);
  });

  it('SHOULD end a run with a SKIPPED without naming anyone AND drop a run that ended before the period', () => {
    const marks = [
      reportMark('task-1', '2026-12-04', RoutineMarkStatus.SKIPPED),
      ...doneMarks('task-1', '2026-12-05', '2026-12-23'),
    ];

    expect(runs(marks)[0]).toMatchObject({
      endedById: null,
      endedOn: '2026-12-04',
      endedState: 'SKIPPED',
    });
    expect(runs(marks, '2026-12-07')).toEqual([]);
  });

  it('SHOULD not list two misses, a non member, a personal task or an archived one', () => {
    const two = doneMarks('task-1', '2026-12-03', '2026-12-23');

    expect(runs(two)).toEqual([]);
    expect(runs([], '2026-12-01', [task], new Set(['user-b']))).toEqual([]);
    expect(runs([], '2026-12-01', [personalDaily({ startDate: '2026-12-01' })])).toEqual([]);
    expect(
      runs([], '2026-12-01', [
        dailyFamilyTask({
          archivedAt: new Date('2026-12-20T00:00:00.000Z'),
          startDate: '2026-12-01',
        }),
      ]),
    ).toEqual([]);
  });

  it('SHOULD give no name WHEN the DONE that ended the run has no author', () => {
    const marks = doneMarks('task-1', '2026-12-04', '2026-12-23', { doneById: null });

    expect(runs(marks)[0]).toMatchObject({ endedById: null, endedState: 'DONE' });
  });

  it('SHOULD order the runs by the newest end, then by name, then by member, at most three', () => {
    const zed = dailyFamilyTask({ id: 'task-z', name: 'Zed', startDate: '2026-12-01' });
    const alpha = dailyFamilyTask({ id: 'task-a', name: 'Alpha', startDate: '2026-12-01' });
    const twin = dailyFamilyTask({ id: 'task-t', name: 'Alpha', startDate: '2026-12-01' });
    const late = dailyFamilyTask({ id: 'task-l', name: 'Late', startDate: '2026-12-10' });
    const marks = [
      ...doneMarks('task-z', '2026-12-04', '2026-12-23'),
      ...doneMarks('task-a', '2026-12-04', '2026-12-23'),
      ...doneMarks('task-t', '2026-12-04', '2026-12-23'),
      ...doneMarks('task-l', '2026-12-14', '2026-12-23'),
    ];

    expect(runs(marks, '2026-12-01', [zed, alpha, twin, late]).map((run) => run.taskId)).toEqual([
      'task-l',
      'task-a',
      'task-t',
    ]);
  });
});
