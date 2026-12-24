import { swapRequestFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { rotationOf } from '@routine/domain/entity/mocks/routine.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { DayTask } from '@routine/domain/entity/DayTask';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

// Monday 2026-12-21, 10:00 local.
const clock = { minutes: 600, today: '2026-12-21' };
const now = new Date('2026-12-21T13:00:00.000Z');
const me = 'user-1';
const owners = [
  { owner: OwnerType.USER, ownerId: me },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const personalOnly = [{ owner: OwnerType.USER, ownerId: me }];
const daily = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-12-01',
} as const;
const familyRoutine = {
  archived: false,
  color: '#C2410C',
  icon: 'home',
  id: 'routine-f',
  name: 'Family',
  ownerId: 'fam-1',
  ownerType: OwnerType.FAMILY,
};

function task(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({
    ...daily,
    id,
    name: id,
    time: { kind: RoutineTimeKind.ANY },
    ...overrides,
  });
}
function family(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return task(id, { routine: familyRoutine, ...overrides });
}
function weekly(id: string, times: number, overrides: Partial<DayTask> = {}): DayTask {
  return task(id, {
    frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: times },
    ...overrides,
  });
}
function run(tasks: DayTask[], extra: Partial<Parameters<typeof setup.execute>[0]> = {}) {
  spies.findDayTasks.mockResolvedValue(tasks);

  return setup.execute({ accessibleOwners: owners, clock, now, userId: me, ...extra });
}

describe('GetRoutineHomeUseCase', () => {
  it('SHOULD skip the overrides AND request reads for a personal-only user', async () => {
    const home = await run([task('a'), task('b')], { accessibleOwners: personalOnly });

    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
    expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();
    expect(spies.findDayTasks).toHaveBeenCalledWith(personalOnly);
    expect(spies.findMarks).toHaveBeenCalledWith({
      from: '2026-12-14',
      onceTaskIds: [],
      taskIds: ['a', 'b'],
      to: '2026-12-29',
    });
    expect(home.summary).toMatchObject({ done: 0, due: 2, tomorrowDue: 2 });
    expect(home.hasRoutines).toBe(true);
  });

  it('SHOULD read the overrides of family tasks AND the requests of the readable families once', async () => {
    await run([family('a'), task('b')]);

    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(['a'], '2026-12-14', '2026-12-29');
    expect(swaps.findRequestsForFamilies).toHaveBeenCalledWith({
      familyIds: ['fam-1'],
      since: new Date('2026-12-20T13:00:00.000Z'),
      userId: me,
    });
  });

  it('SHOULD flag a family task without assignee as anyMember AND keep it in the set', async () => {
    const home = await run([family('a')]);

    expect(home.pending).toHaveLength(1);
    expect(home.pending[0]).toMatchObject({ ownerUserId: null });
    expect(home.pending[0].task.routine.ownerType).toBe(OwnerType.FAMILY);
  });

  it('SHOULD not count the task of another member AND count one a swap took to me', async () => {
    const taken = family('taken', { assigneeIds: ['marina'] });
    const marinas = family('marinas', { assigneeIds: ['marina'] });

    expect((await run([marinas])).summary.due).toBe(0);

    swaps.findOverridesBetween.mockResolvedValue([
      { dueDate: '2026-12-21', source: 'DIRECT', taskId: 'taken', userId: me },
    ]);

    const home = await run([taken, marinas]);

    expect(home.pending.map((row) => row.task.id)).toEqual(['taken']);
    expect(home.summary.due).toBe(1);
  });

  it('SHOULD follow the rotation turn: mine yes, someone else no', async () => {
    const rotating = (id: string, members: string[]) =>
      family(id, {
        assignmentMode: RoutineAssignmentMode.ROTATION,
        assigneeIds: members,
        rotation: rotationOf(members),
      });

    // The anchor Monday belongs to the first member.
    expect((await run([rotating('mine', [me, 'marina'])])).summary.due).toBe(1);
    expect((await run([rotating('theirs', ['marina', me])])).summary.due).toBe(0);
  });

  it('SHOULD keep a task with several assignees that include me', async () => {
    expect((await run([family('a', { assigneeIds: ['x', me] })])).summary.due).toBe(1);
    expect((await run([family('b', { assigneeIds: ['x', 'y'] })])).summary.due).toBe(0);
  });

  it('SHOULD count skipped in due, only DONE in done, AND ignore weekly and not-due tasks for tomorrow', async () => {
    spies.findMarks.mockResolvedValue([
      markFixture({ taskId: 'a' }),
      markFixture({ id: 'm2', status: RoutineMarkStatus.SKIPPED, taskId: 'b' }),
    ]);

    const home = await run([
      task('a'),
      task('b'),
      task('c'),
      weekly('w', 3),
      task('mon', {
        frequency: {
          interval: 1,
          kind: RoutineFrequencyKind.INTERVAL,
          unit: RecurrenceUnit.WEEK,
          weekdays: [1],
        },
      }),
    ]);

    expect(home.summary).toMatchObject({ done: 1, due: 4, skipped: 1, tomorrowDue: 3 });
    expect(home.pendingTotal).toBe(2);
    expect(home.pending.map((row) => row.task.id)).toEqual(['c', 'mon']);
  });

  it('SHOULD show a weekly goal at 0 and 1 of 3, drop it at 3 of 3 AND never count it as due or pending', async () => {
    const marks = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        markFixture({ dueDate: `2026-12-${21 - index - 1}`, id: `m${index}`, taskId: 'gym' }),
      );

    spies.findMarks.mockResolvedValue([]);
    const open = await run([weekly('gym', 3)]);

    expect(open.weekGoals.map((row) => row.week)).toEqual([{ done: 0, target: 3 }]);
    expect(open.summary.due).toBe(0);
    expect(open.pending).toEqual([]);

    // Two marks this week: Monday is the 21st, so only today can hold marks of the current week.
    spies.findMarks.mockResolvedValue(marks(0));
    spies.findMarks.mockResolvedValue([
      markFixture({ dueDate: '2026-12-21', id: 'm0', taskId: 'gym' }),
    ]);

    const one = await run([weekly('gym', 3)]);

    expect(one.weekGoals[0].week).toEqual({ done: 1, target: 3 });
    expect(one.weekGoalsTotal).toBe(1);

    spies.findMarks.mockResolvedValue([
      markFixture({ dueDate: '2026-12-21', id: 'm0', taskId: 'gym' }),
      markFixture({ dueDate: '2026-12-21', id: 'm1', taskId: 'gym' }),
      markFixture({ dueDate: '2026-12-21', id: 'm2', taskId: 'gym' }),
    ]);

    const met = await run([weekly('gym', 3)]);

    expect(met.weekGoals).toEqual([]);
    expect(met.weekGoalsTotal).toBe(0);
  });

  it('SHOULD order the week goals by progress AND cut them at 3 with the real total', async () => {
    spies.findMarks.mockResolvedValue([markFixture({ id: 'm', taskId: 'w1' })]);

    const home = await run([
      weekly('w0', 3),
      weekly('w1', 3),
      weekly('w2', 3),
      weekly('w3', 3),
      weekly('w4', 3),
    ]);

    expect(home.weekGoals.map((row) => row.task.id)).toEqual(['w0', 'w2', 'w3']);
    expect(home.weekGoalsTotal).toBe(5);
  });

  it('SHOULD return 5 pending rows in the home order with the total', async () => {
    const home = await run([
      task('any'),
      task('evening', { time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.EVENING } }),
      task('t19', { time: { kind: RoutineTimeKind.EXACT, time: '19:00' } }),
      task('morning', { time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.MORNING } }),
      task('t08', { time: { kind: RoutineTimeKind.EXACT, time: '08:00' } }),
    ]);

    // 08:00 is already late at 10:00, so it comes first as OVERDUE; the rest by time.
    expect(home.pending.map((row) => row.task.id)).toEqual([
      't08',
      't19',
      'morning',
      'evening',
      'any',
    ]);
    expect(home.pending[0].state).toBe('OVERDUE');
    expect(home.pendingTotal).toBe(5);
  });

  it('SHOULD cut the pending list at 30 AND keep the real total', async () => {
    const home = await run(
      Array.from({ length: 31 }, (_, index) => task(`t${String(index).padStart(2, '0')}`)),
    );

    expect(home.pending).toHaveLength(30);
    expect(home.pendingTotal).toBe(31);
    expect(home.summary.due).toBe(31);
  });

  it('SHOULD put an OVERDUE row before a PENDING one', async () => {
    const home = await run([
      task('later', { time: { kind: RoutineTimeKind.EXACT, time: '09:00' } }),
      task('exact', { time: { kind: RoutineTimeKind.EXACT, time: '07:00' } }),
      task('pend', { time: { kind: RoutineTimeKind.EXACT, time: '11:00' } }),
    ]);

    expect(home.pending.map((row) => [row.task.id, row.state])).toEqual([
      ['exact', 'OVERDUE'],
      ['later', 'OVERDUE'],
      ['pend', 'PENDING'],
    ]);
  });

  it('SHOULD count yesterday ONCE occurrence in myOverdue, never as a pending row, AND ignore MISSED', async () => {
    const once = task('once', {
      frequency: { kind: RoutineFrequencyKind.ONCE },
      startDate: '2026-12-20',
    });
    const home = await run([once, task('daily')]);

    expect(home.pending.map((row) => row.task.id)).toEqual(['daily']);
    expect(home.summary.myOverdue).toBe(1);
    // The daily one of yesterday is MISSED (not counted) AND today's late ones are rows (not counted).
    expect((await run([task('daily')])).summary.myOverdue).toBe(0);
  });

  it('SHOULD count the incoming requests but not those of an archived family', async () => {
    swaps.findRequestsForFamilies.mockResolvedValue({
      dismissed: new Map(),
      requests: [
        swapRequestFixture({ id: 'r1', requesterId: 'marina', targetUserId: me }),
        swapRequestFixture({
          familyId: 'fam-old',
          id: 'r2',
          requesterId: 'marina',
          targetUserId: me,
        }),
      ],
    });

    expect((await run([family('a')])).summary.incomingRequests).toBe(1);
    expect(
      (await run([task('a')], { accessibleOwners: personalOnly })).summary.incomingRequests,
    ).toBe(0);
  });

  it('SHOULD narrow to the personal owner OR to a family with ownerIds', async () => {
    const tasks = [task('p'), family('f')];

    await run(tasks, { ownerIds: [me] });
    expect(spies.findDayTasks).toHaveBeenLastCalledWith([{ owner: OwnerType.USER, ownerId: me }]);
    expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();

    await run(tasks, { ownerIds: ['fam-1'] });
    expect(spies.findDayTasks).toHaveBeenLastCalledWith([
      { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
    ]);
  });

  it('SHOULD skip an archived family named explicitly AND answer empty with zero reads when none is left', async () => {
    const home = await run([task('a')], { ownerIds: ['fam-old'] });

    expect(home).toEqual({
      hasRoutines: false,
      pending: [],
      pendingTotal: 0,
      summary: { done: 0, due: 0, incomingRequests: 0, myOverdue: 0, skipped: 0, tomorrowDue: 0 },
      today: '2026-12-21',
      weekGoals: [],
      weekGoalsTotal: 0,
    });
    expect(spies.findDayTasks).not.toHaveBeenCalled();
    expect(spies.findMarks).not.toHaveBeenCalled();
    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
    expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 for an owner id that is not readable', async () => {
    await expect(run([], { ownerIds: ['stranger'] })).rejects.toMatchObject({ status: 403 });
    expect(spies.findDayTasks).not.toHaveBeenCalled();
  });

  it('SHOULD have hasRoutines false without tasks AND true when all belong to others', async () => {
    expect((await run([])).hasRoutines).toBe(false);

    const home = await run([family('a', { assigneeIds: ['marina'] })]);

    expect(home.hasRoutines).toBe(true);
    expect(home.summary.due).toBe(0);
  });

  it('SHOULD take today from the user clock, not from the server (23:30 local)', async () => {
    const late = { minutes: 1410, today: '2026-12-21' };
    // The server is already on the 22nd in UTC; the user is still on the 21st.
    const home = await run([task('a')], { clock: late, now: new Date('2026-12-22T02:30:00.000Z') });

    expect(home.today).toBe('2026-12-21');
    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-12-14', to: '2026-12-29' }),
    );
    expect(home.summary.tomorrowDue).toBe(1);
  });
});
