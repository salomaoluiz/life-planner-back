import { DayTask } from '@routine/domain/entity/DayTask';
import { rotationOf } from '@routine/domain/entity/mocks/routine.fixture';
import {
  overrideFixture,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { build, listOpenPast, maintenanceOverdueCount, myOverdueCount } from './index';

const clock = { minutes: 600, today: '2026-12-21' };
const daily: Pick<DayTask, 'frequency' | 'startDate'> = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-01-01',
};
function dayTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({ ...daily, id, name: id, ...overrides });
}
function once(startDate: string, id = 'task-once'): DayTask {
  return dayTaskFixture({
    frequency: { kind: RoutineFrequencyKind.ONCE },
    id,
    name: id,
    startDate,
  });
}
function run(tasks = [dayTask('task-1')], marks = [markFixture()], date = clock.today) {
  return build({ clock, date, marks, tasks });
}
function weekly(times: number, id = 'task-w'): DayTask {
  return dayTaskFixture({
    frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: times },
    id,
    name: id,
    startDate: '2026-12-01',
  });
}

describe('maintenanceOverdue (spec 185 FR 19)', () => {
  const monthly: Pick<DayTask, 'frequency' | 'startDate'> = {
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
    startDate: '2026-10-15',
  };

  it('SHOULD count a maintenance task with an overdue date once AND ignore the other tasks', () => {
    const maintenance = dayTaskFixture({ ...monthly, id: 'm-1', name: 'm-1' });
    const day = build({
      clock,
      date: clock.today,
      marks: [],
      tasks: [maintenance, dayTask('daily-1')],
    });

    // 2026-12-15 is overdue on the 21st; the daily task is not maintenance.
    expect(day.summary.maintenanceOverdue).toBe(1);
  });

  it('SHOULD not count a task flagged off, nor a floating task that is not overdue yet', () => {
    const off = dayTaskFixture({ ...monthly, id: 'm-2', maintenance: false, name: 'm-2' });
    const calm = dayTaskFixture({
      ...monthly,
      id: 'm-3',
      maintenance: true,
      name: 'm-3',
      startDate: '2026-12-25',
    });

    expect(
      build({ clock, date: clock.today, marks: [], tasks: [off, calm] }).summary,
    ).toMatchObject({ maintenanceOverdue: 0 });
    expect(maintenanceOverdueCount([])).toBe(0);
    expect(RoutineScheduleMode.CALENDAR).toBe('CALENDAR');
  });
});

describe('DayOccurrences.build', () => {
  it('SHOULD list a daily task as pending', () => {
    const day = run([dayTask('task-1')], []);

    expect(day.items).toHaveLength(1);
    expect(day.items[0]).toMatchObject({ dueDate: '2026-12-21', mark: null, state: 'PENDING' });
    expect(day.summary).toEqual({
      done: 0,
      due: 1,
      maintenanceOverdue: 0,
      myOverdue: 0,
      skipped: 0,
    });
  });

  // Every Tuesday: the 2026-12-15 occurrence is overdue on Monday 2026-12-21 (missed only on the 22nd).
  function tuesday(id: string, overrides: Partial<DayTask> = {}): DayTask {
    return dayTask(id, {
      frequency: {
        interval: 1,
        kind: RoutineFrequencyKind.INTERVAL,
        unit: RecurrenceUnit.WEEK,
        weekdays: [2],
      },
      startDate: '2026-11-01',
      ...overrides,
    });
  }

  it('SHOULD put an overdue occurrence in previous AND show an older, missed one as MISSED outside it', () => {
    const day = run([tuesday('task-1')], []);

    expect(day.previous.map((item) => item.dueDate)).toEqual(['2026-12-15']);
    expect(day.previous.every((item) => item.state === OccurrenceStateValue.OVERDUE)).toBe(true);
    expect(day.previousTotal).toBe(1);
    expect(
      listOpenPast({
        clock,
        marks: [],
        now: new Date(),
        overrides: new Map(),
        tasks: [dayTask('task-1')],
        viewerId: null,
      })
        .filter((item) => item.state === OccurrenceStateValue.MISSED)
        .map((item) => item.dueDate),
    ).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
  });

  it('SHOULD show a daily task due yesterday as MISSED when browsing yesterday', () => {
    const day = run([dayTask('task-1')], [], '2026-12-20');

    expect(day.items[0]).toMatchObject({
      dueDate: '2026-12-20',
      missedOn: '2026-12-21',
      state: 'MISSED',
    });
  });

  it('SHOULD cap previous at 5 oldest first AND keep the true total', () => {
    const tasks = Array.from({ length: 7 }, (_, index) => tuesday(`task-${index}`));
    const day = run(tasks, []);

    expect(day.previous).toHaveLength(5);
    expect(day.previousTotal).toBe(7);
    expect(day.previous.map((item) => item.task.id)).toEqual([
      'task-0',
      'task-1',
      'task-2',
      'task-3',
      'task-4',
    ]);
  });

  it('SHOULD count only the viewer own overdue AND personal ones, today late ones included', () => {
    function family(id: string, owner: string[]) {
      return tuesday(id, {
        assigneeIds: owner,
        routine: { ...dayTask(id).routine, ownerType: OwnerType.FAMILY },
      });
    }
    const personal = tuesday('task-p', {
      routine: { ...dayTask('task-p').routine, ownerType: OwnerType.USER },
    });
    const late = dayTask('task-late', { time: { kind: RoutineTimeKind.EXACT, time: '08:00' } });
    const day = build({
      clock,
      date: clock.today,
      marks: [markFixture({ dueDate: '2026-12-20', taskId: 'task-late' })],
      tasks: [
        family('task-me', ['me']),
        family('task-other', ['other']),
        family('task-none', []),
        personal,
        late,
      ],
      viewerId: 'me',
    });

    // task-me 12-15, task-p 12-15 and the late task of today.
    expect(day.summary.myOverdue).toBe(3);
    expect(day.previousTotal).toBe(4);
    expect(myOverdueCount([], 'me')).toBe(0);
  });

  describe('myOverdueCount with a bound (spec 181)', () => {
    const daily08 = dayTask('task-late', { time: { kind: RoutineTimeKind.EXACT, time: '08:00' } });
    function openPast(tasks: DayTask[]) {
      return listOpenPast({
        clock,
        marks: [],
        now: new Date(),
        overrides: new Map(),
        tasks,
        viewerId: 'me',
      });
    }

    it('SHOULD exclude today late occurrence AND include yesterday one when before is today', () => {
      const items = openPast([daily08, once('2026-12-20')]);

      expect(myOverdueCount(items, 'me')).toBe(2);
      expect(myOverdueCount(items, 'me', clock.today)).toBe(1);
      expect(myOverdueCount(items, 'me', '2026-12-20')).toBe(0);
    });

    it('SHOULD keep the default unchanged AND never count a MISSED occurrence', () => {
      const items = openPast([dayTask('task-1')]);

      expect(items.some((item) => item.state === OccurrenceStateValue.MISSED)).toBe(true);
      expect(myOverdueCount(items, 'me', clock.today)).toBe(
        items.filter(
          (item) => item.state === OccurrenceStateValue.OVERDUE && item.dueDate < clock.today,
        ).length,
      );
      expect(myOverdueCount(items, null, clock.today)).toBe(0);
    });
  });

  it('SHOULD keep previous empty AND myOverdue unchanged when browsing another date', () => {
    const today = run([tuesday('task-1')], []);
    const other = run([tuesday('task-1')], [], '2026-12-23');

    expect(other.previous).toEqual([]);
    expect(other.previousTotal).toBe(today.previousTotal);
    expect(other.summary.myOverdue).toBe(today.summary.myOverdue);
  });

  it('SHOULD fill missedOn only for unmarked INTERVAL occurrences', () => {
    const day = run(
      [dayTask('task-1'), once('2026-12-21'), weekly(2)],
      [markFixture({ dueDate: '2026-12-21', taskId: 'task-1' })],
    );

    expect(day.items.find((item) => item.task.id === 'task-1')?.missedOn).toBeNull();
    expect(day.items.find((item) => item.task.id === 'task-once')?.missedOn).toBeNull();
    expect(day.items.find((item) => item.task.id === 'task-w')?.missedOn).toBeNull();
    expect(run([dayTask('task-1')], []).items[0].missedOn).toBe('2026-12-22');
  });

  it('SHOULD keep a ONCE of 20 days ago in previous until it is marked', () => {
    const task = once('2026-12-01');

    expect(run([task], []).previous.map((item) => item.dueDate)).toEqual(['2026-12-01']);
    expect(
      run([task], [markFixture({ dueDate: '2026-12-01', taskId: 'task-once' })]).previous,
    ).toEqual([]);
  });

  it('SHOULD show nothing in previous or upcoming on a day that is not today', () => {
    const day = run([dayTask('task-1')], [], '2026-12-23');

    expect(day.previous).toEqual([]);
    expect(day.upcoming).toEqual([]);
    expect(day.items[0]).toMatchObject({ dueDate: '2026-12-23', state: 'PENDING' });
  });

  it('SHOULD list the next 7 days, unmarked only, INTERVAL and ONCE only, capped at 20', () => {
    const many = Array.from({ length: 5 }, (_, index) => dayTask(`task-${index}`));
    const day = run(
      [...many, weekly(2)],
      [markFixture({ dueDate: '2026-12-22', taskId: 'task-0' })],
    );

    expect(day.upcoming).toHaveLength(20);
    expect(day.upcoming.every((item) => item.dueDate > '2026-12-21')).toBe(true);
    expect(day.upcoming.some((item) => item.task.id === 'task-w')).toBe(false);
    expect(
      day.upcoming.some((item) => item.task.id === 'task-0' && item.dueDate === '2026-12-22'),
    ).toBe(false);
  });

  it('SHOULD show a TIMES_PER_WEEK task with its counter on each day while the target is open', () => {
    const task = weekly(2);

    expect(run([task], [], '2026-12-23').items[0]).toMatchObject({
      state: 'PENDING',
      week: { done: 0, target: 2 },
    });
    expect(run([task], []).previous).toEqual([]);
  });

  it('SHOULD move a TIMES_PER_WEEK task to week goals when the target is met', () => {
    const task = weekly(2);
    const marks = [
      markFixture({
        dueDate: '2026-12-21',
        markedAt: new Date('2026-12-21T08:00:00Z'),
        taskId: 'task-w',
      }),
      markFixture({
        dueDate: '2026-12-23',
        id: 'm2',
        markedAt: new Date('2026-12-23T08:00:00Z'),
        taskId: 'task-w',
      }),
    ];
    const thursday = run([task], marks, '2026-12-24');

    expect(thursday.items).toEqual([]);
    expect(thursday.weekGoals).toHaveLength(1);
    expect(thursday.weekGoals[0]).toMatchObject({
      dueDate: '2026-12-23',
      state: 'DONE',
      week: { done: 2, target: 2 },
    });

    const monday = run([task], marks, '2026-12-21');

    expect(monday.weekGoals).toEqual([]);
    expect(monday.items[0]).toMatchObject({ state: 'DONE', week: { done: 2, target: 2 } });
  });

  it('SHOULD NOT count skipped marks toward the week target', () => {
    const marks = [
      markFixture({ status: RoutineMarkStatus.SKIPPED, taskId: 'task-w' }),
      markFixture({
        dueDate: '2026-12-22',
        id: 'm2',
        status: RoutineMarkStatus.SKIPPED,
        taskId: 'task-w',
      }),
    ];
    const day = run([weekly(2)], marks, '2026-12-23');

    expect(day.items[0].week).toEqual({ done: 0, target: 2 });
    expect(day.weekGoals).toEqual([]);
  });

  it('SHOULD show a mark done ahead on its due date AND keep the next occurrence on schedule', () => {
    const task = dayTask('task-3', {
      frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
      startDate: '2026-12-18',
    });
    const mark = markFixture({ doneOn: '2026-12-21', dueDate: '2026-12-24', taskId: 'task-3' });

    expect(run([task], [mark], '2026-12-24').items[0]).toMatchObject({ state: 'DONE' });
    expect(run([task], [mark], '2026-12-27').items[0]).toMatchObject({
      dueDate: '2026-12-27',
      state: 'PENDING',
    });
  });

  it('SHOULD show a mark nowhere when its date is no longer due', () => {
    const task = dayTask('task-1', {
      frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
      startDate: '2026-12-21',
    });
    const mark = markFixture({ dueDate: '2026-12-22', taskId: 'task-1' });
    const day = run([task], [mark], '2026-12-22');

    expect(day.items).toEqual([]);
    expect(run([task], [mark]).upcoming.map((item) => item.dueDate)).not.toContain('2026-12-22');
  });

  it('SHOULD leave skipped out of due AND count done, ignoring previous and upcoming', () => {
    const tasks = [dayTask('task-1'), dayTask('task-2'), dayTask('task-3')];
    const marks = [
      markFixture({ taskId: 'task-1' }),
      markFixture({ id: 'm2', status: RoutineMarkStatus.SKIPPED, taskId: 'task-2' }),
    ];

    expect(run(tasks, marks).summary).toEqual({
      done: 1,
      due: 2,
      maintenanceOverdue: 0,
      myOverdue: 0,
      skipped: 1,
    });
  });

  it('SHOULD never mark a future day overdue AND respect start and end dates', () => {
    const ended = dayTask('task-end', { endDate: '2026-12-20' });
    const later = dayTask('task-later', { startDate: '2026-12-25' });
    const day = run([ended, later, dayTask('task-1')], [], '2026-12-26');

    expect(day.items.map((item) => item.task.id)).toEqual(['task-1', 'task-later']);
    expect(day.items.every((item) => item.state === 'PENDING')).toBe(true);
  });

  it('SHOULD order EXACT by time, then PERIOD, then ANY, then names without accents', () => {
    function at(id: string, time: DayTask['time'], name = id): DayTask {
      return dayTask(id, { name, time });
    }
    const tasks = [
      at('any', { kind: RoutineTimeKind.ANY }),
      at('evening', { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.EVENING }),
      at('morning', { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.MORNING }),
      at('late', { kind: RoutineTimeKind.EXACT, time: '15:00' }),
      at('early', { kind: RoutineTimeKind.EXACT, time: '08:00' }),
      at('b', { kind: RoutineTimeKind.ANY }, 'Banho'),
      at('a', { kind: RoutineTimeKind.ANY }, 'água'),
    ];

    expect(run(tasks, []).items.map((item) => item.task.id)).toEqual([
      'early',
      'late',
      'morning',
      'evening',
      'a',
      'any',
      'b',
    ]);
  });

  it('SHOULD order previous by due date', () => {
    const day = run([tuesday('task-b'), tuesday('task-a')], []);

    expect(day.previous.slice(0, 2).map((item) => `${item.dueDate}/${item.task.id}`)).toEqual([
      '2026-12-15/task-a',
      '2026-12-15/task-b',
    ]);
  });

  describe('rotation (spec 175)', () => {
    // Daily task, rotation by occurrence [a, b, c] anchored on 2026-12-21 (today): 21 = a, 22 = b, 23 = c ...
    function rotating(overrides: Partial<DayTask> = {}): DayTask {
      return dayTask('task-r', {
        assignmentMode: RoutineAssignmentMode.ROTATION,
        rotation: rotationOf(['a', 'b', 'c']),
        startDate: '2026-12-14',
        ...overrides,
      });
    }

    it('SHOULD put the computed turn on pending items, previous (negative k) AND upcoming', () => {
      const day = run([rotating()], []);
      const past = listOpenPast({
        clock,
        marks: [],
        now: new Date(),
        overrides: new Map(),
        tasks: [rotating()],
        viewerId: null,
      });

      expect(day.items[0]).toMatchObject({ dueDate: '2026-12-21', turnUserId: 'a' });
      expect(past.find((item) => item.dueDate === '2026-12-20')?.turnUserId).toBe('c');
      expect(past.find((item) => item.dueDate === '2026-12-19')?.turnUserId).toBe('b');
      expect(day.upcoming.find((item) => item.dueDate === '2026-12-22')?.turnUserId).toBe('b');
      expect(day.upcoming.find((item) => item.dueDate === '2026-12-24')?.turnUserId).toBe('a');
    });

    it('SHOULD use the stored turn of a marked occurrence, null stays null', () => {
      const task = rotating();
      const stored = run([task], [markFixture({ taskId: 'task-r', turnUserId: 'z' })]);
      const empty = run([task], [markFixture({ taskId: 'task-r', turnUserId: null })]);

      expect(stored.items[0].turnUserId).toBe('z');
      expect(empty.items[0].turnUserId).toBeNull();
    });

    it('SHOULD fill rotationNext only for the OCCURRENCE unit', () => {
      const byOccurrence = run([rotating()], []);
      const byWeek = run(
        [
          rotating({
            rotation: { ...rotationOf(['a', 'b']), unit: RoutineRotationUnit.WEEK },
          }),
        ],
        [],
      );

      expect(byOccurrence.items[0].rotationNext).toEqual({ date: '2026-12-22', userId: 'b' });
      expect(byWeek.items[0].rotationNext).toBeNull();
      expect(byWeek.items[0].turnUserId).toBe('a');
    });

    it('SHOULD leave turn and next null on an ASSIGNEES task', () => {
      const day = run([dayTask('task-1')], []);

      expect(day.items[0]).toMatchObject({ rotationNext: null, turnUserId: null });
    });

    it('SHOULD carry the turn of the week on a TIMES_PER_WEEK rotation, in items AND week goals', () => {
      const task = dayTaskFixture({
        assignmentMode: RoutineAssignmentMode.ROTATION,
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 1 },
        id: 'task-w',
        name: 'task-w',
        rotation: { ...rotationOf(['a', 'b']), unit: RoutineRotationUnit.WEEK },
        startDate: '2026-12-01',
      });
      const open = run([task], []);
      const met = run(
        [task],
        [markFixture({ dueDate: '2026-12-22', taskId: 'task-w', turnUserId: 'a' })],
      );

      expect(open.items[0].turnUserId).toBe('a');
      expect(met.weekGoals[0].turnUserId).toBe('a');
    });
  });

  describe('owner, overrides and requests (spec 177)', () => {
    const now = new Date('2026-12-21T13:00:00.000Z');
    function family(id: string, overrides: Partial<DayTask> = {}): DayTask {
      return dayTask(id, {
        routine: {
          archived: false,
          color: '#4F5BD5',
          icon: 'clock-outline',
          id: 'routine-f',
          name: 'House',
          ownerId: 'fam-1',
          ownerType: OwnerType.FAMILY,
        },
        ...overrides,
      });
    }
    function rotatingFamily(): DayTask {
      return family('task-r', {
        assignmentMode: RoutineAssignmentMode.ROTATION,
        rotation: rotationOf(['a', 'b', 'c']),
        startDate: '2026-12-14',
      });
    }
    function overrides(...rows: RoutineTurnOverride[]): Map<string, RoutineTurnOverride> {
      return new Map(rows.map((row) => [ownerKey(row.taskId, row.dueDate), row]));
    }
    function runWith(
      tasks: DayTask[],
      extra: Partial<Parameters<typeof build>[0]> = {},
      marks = [] as ReturnType<typeof markFixture>[],
    ) {
      return build({ clock, date: clock.today, marks, now, tasks, viewerId: 'a', ...extra });
    }

    it('SHOULD change ownerUserId AND turnUserId of a rotation row with an override', () => {
      const day = runWith([rotatingFamily()], {
        overrides: overrides(
          overrideFixture({ dueDate: '2026-12-21', taskId: 'task-r', userId: 'c' }),
        ),
      });

      expect(day.items[0]).toMatchObject({
        override: expect.objectContaining({ userId: 'c' }),
        ownerUserId: 'c',
        turnUserId: 'c',
      });
    });

    it('SHOULD follow the override of the next date in rotationNext', () => {
      const day = runWith([rotatingFamily()], {
        overrides: overrides(
          overrideFixture({ dueDate: '2026-12-22', taskId: 'task-r', userId: 'c' }),
        ),
      });

      expect(day.items[0].rotationNext).toEqual({ date: '2026-12-22', userId: 'c' });
    });

    it('SHOULD give a single assignee with an override ownerUserId = override AND turnUserId = override, none without', () => {
      const single = family('task-s', { assigneeIds: ['a'] });
      const plain = runWith([single]);
      const changed = runWith([single], {
        overrides: overrides(
          overrideFixture({ dueDate: '2026-12-21', taskId: 'task-s', userId: 'b' }),
        ),
      });

      expect(plain.items[0]).toMatchObject({ override: null, ownerUserId: 'a', turnUserId: null });
      expect(changed.items[0]).toMatchObject({ ownerUserId: 'b', turnUserId: 'b' });
    });

    it('SHOULD keep ownerUserId AND expose the stored turn on a marked single-assignee occurrence (spec 178)', () => {
      const single = family('task-s', { assigneeIds: ['a'] });
      const day = runWith([single], {}, [markFixture({ taskId: 'task-s', turnUserId: 'a' })]);

      expect(day.items[0]).toMatchObject({ override: null, ownerUserId: 'a', turnUserId: 'a' });
    });

    it('SHOULD keep the stored turn of a marked row though a later override exists', () => {
      const day = runWith(
        [rotatingFamily()],
        {
          overrides: overrides(
            overrideFixture({ dueDate: '2026-12-21', taskId: 'task-r', userId: 'c' }),
          ),
        },
        [markFixture({ taskId: 'task-r', turnUserId: 'b' })],
      );

      expect(day.items[0]).toMatchObject({ ownerUserId: 'b', turnUserId: 'b' });
      expect(day.items[0].canRequest).toBe(false);
    });

    it('SHOULD allow a request only on the viewer own pending unmarked family occurrence in range', () => {
      const mine = runWith([rotatingFamily()]);
      const notMine = runWith([rotatingFamily()], { viewerId: 'b' });
      const personal = runWith([dayTask('task-p', { assigneeIds: ['a'] })]);
      const several = runWith([family('task-m', { assigneeIds: ['a', 'b'] })]);
      const weeklyTask = runWith([
        { ...weekly(2), assigneeIds: ['a'], routine: family('x').routine },
      ]);

      expect(mine.items[0].canRequest).toBe(true);
      expect(mine.upcoming.length).toBeGreaterThan(0);
      expect(mine.upcoming.find((item) => item.dueDate === '2026-12-24')?.canRequest).toBe(true);
      expect(notMine.items[0].canRequest).toBe(false);
      expect(personal.items[0].canRequest).toBe(false);
      expect(several.items[0].canRequest).toBe(false);
      expect(weeklyTask.items[0].canRequest).toBe(false);
      expect(runWith([rotatingFamily()], { viewerId: undefined }).items[0].canRequest).toBe(false);
    });

    it('SHOULD refuse a request on an overdue occurrence AND on past days', () => {
      const late = build({
        clock: { minutes: 1300, today: '2026-12-21' },
        date: '2026-12-21',
        marks: [],
        now,
        tasks: [
          family('task-r', {
            assigneeIds: ['a'],
            time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
          }),
        ],
        viewerId: 'a',
      });

      expect(late.items[0].state).toBe(OccurrenceStateValue.OVERDUE);
      expect(late.items[0].canRequest).toBe(false);
      expect(late.previous.every((item) => !item.canRequest)).toBe(true);
    });

    it('SHOULD refuse a second request while the occurrence is in an OPEN request, as the main or the swap side', () => {
      const task = rotatingFamily();
      const main = swapRequestFixture({
        dueDate: '2026-12-21',
        requesterId: 'a',
        targetUserId: 'b',
        taskId: 'task-r',
      });
      const side = swapRequestFixture({
        dueDate: '2026-12-25',
        id: 'request-2',
        kind: RoutineSwapKind.SWAP,
        requesterId: 'b',
        swapDueDate: '2026-12-21',
        swapTaskId: 'task-r',
        targetUserId: 'a',
        taskId: 'task-other',
      });

      expect(runWith([task], { requests: [main] }).items[0].canRequest).toBe(false);
      expect(runWith([task], { requests: [side] }).items[0].canRequest).toBe(false);
      expect(
        runWith([task], {
          requests: [{ ...main, status: RoutineSwapStatus.REFUSED }],
        }).items[0].canRequest,
      ).toBe(true);
    });

    it('SHOULD carry the viewer outgoing request as main side: OPEN, plus ACCEPTED or REFUSED of the last 24 h', () => {
      const task = rotatingFamily();
      const open = swapRequestFixture({
        dueDate: '2026-12-21',
        requesterId: 'a',
        targetUserId: 'b',
        taskId: 'task-r',
      });
      const recent = {
        ...open,
        resolvedAt: new Date('2026-12-21T01:00:00.000Z'),
        status: RoutineSwapStatus.REFUSED,
      };
      const old = { ...recent, resolvedAt: new Date('2026-12-19T01:00:00.000Z') };
      const expired = { ...open, expiresAt: new Date('2026-12-21T12:00:00.000Z') };
      const sideOnly = swapRequestFixture({
        dueDate: '2026-12-25',
        kind: RoutineSwapKind.SWAP,
        requesterId: 'b',
        swapDueDate: '2026-12-21',
        swapTaskId: 'task-r',
        targetUserId: 'a',
        taskId: 'task-other',
      });

      expect(runWith([task], { requests: [open] }).items[0].request?.id).toBe('request-1');
      expect(runWith([task], { requests: [recent] }).items[0].request?.status).toBe('REFUSED');
      expect(runWith([task], { requests: [old] }).items[0].request).toBeNull();
      expect(runWith([task], { requests: [expired] }).items[0].request).toBeNull();
      expect(runWith([task], { requests: [sideOnly] }).items[0].request).toBeNull();
      expect(runWith([task], { requests: [open], viewerId: 'b' }).items[0].request).toBeNull();
    });
  });
});
