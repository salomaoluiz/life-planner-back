import {
  rotationOf,
  routineFixture,
  taskFixture,
} from '@routine/domain/entity/mocks/routine.fixture';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  HistoryAction,
  HistoryDayKind,
  HistoryOffScheduleReason,
  OccurrenceStateValue,
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const base = {
  accessibleOwners,
  clock: { minutes: 600, today: '2026-12-24' },
  taskId: 'task-1',
  timeZone: 'America/Sao_Paulo',
  userId: 'user-1',
};
const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });
// Monday, Wednesday and Friday, schedule changed on Dec 10, one assignee.
const trash = taskFixture({
  assigneeIds: ['user-2'],
  scheduleChangedOn: '2026-12-10',
  startDate: '2026-11-02',
});

async function codeOf(promise: Promise<unknown>) {
  return promise.catch((error: { response?: { code?: string } }) => error.response?.code);
}
function dayOf(days: { date: string }[], date: string) {
  return days.find((day) => day.date === date);
}
function found(routine = routineFixture(), task = trash) {
  spies.findTaskForMark.mockResolvedValue({ routine, task });
}
function mark(dueDate: string, overrides = {}) {
  return markFixture({
    doneById: 'user-2',
    doneOn: dueDate,
    dueDate,
    id: `m-${dueDate}`,
    ...overrides,
  });
}

describe('GetTaskHistoryUseCase', () => {
  beforeEach(() => {
    spies.findTaskMarks.mockResolvedValue([]);
  });

  it('SHOULD answer 404 for a missing task AND for a routine of another owner', async () => {
    spies.findTaskForMark.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });

    found(routineFixture({ ownerId: 'stranger' }));
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD answer MONTH_OUT_OF_RANGE for a month outside the range', async () => {
    found();

    expect(await codeOf(setup.execute({ ...base, month: '2026-10' }))).toBe('MONTH_OUT_OF_RANGE');
    expect(await codeOf(setup.execute({ ...base, month: '2027-01' }))).toBe('MONTH_OUT_OF_RANGE');
    expect(await codeOf(setup.execute({ ...base, month: '2026-11' }))).not.toBe(
      'MONTH_OUT_OF_RANGE',
    );
  });

  it('SHOULD default to the current month AND read the marks once for the range', async () => {
    found();

    const data = await setup.execute(base);

    expect(data.month).toBe('2026-12');
    expect(data.range).toEqual({ firstMonth: '2026-11', lastMonth: '2026-12' });
    expect(spies.findTaskMarks).toHaveBeenCalledTimes(1);
    expect(spies.findTaskMarks).toHaveBeenCalledWith({
      floating: false,
      from: '2026-11-01',
      once: false,
      taskId: 'task-1',
      to: '2026-12-31',
    });
  });

  it('SHOULD ask for every mark of a ONCE task', async () => {
    found(
      routineFixture(),
      taskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, startDate: '2026-12-20' }),
    );

    const data = await setup.execute(base);

    expect(spies.findTaskMarks).toHaveBeenCalledWith(expect.objectContaining({ once: true }));
    expect(data.stats).toBeNull();
    expect(data.days).toEqual([
      expect.objectContaining({ date: '2026-12-20', state: OccurrenceStateValue.OVERDUE }),
    ]);
  });

  it('SHOULD describe the days of the month with state, actions AND off-schedule marks', async () => {
    found();
    spies.findTaskMarks.mockResolvedValue([
      mark('2026-12-08'),
      mark('2026-12-18', { doneOn: '2026-12-17' }),
    ]);

    const { days } = await setup.execute(base);

    expect(dayOf(days, '2026-12-14')).toMatchObject({
      actions: [],
      kind: HistoryDayKind.DUE,
      mark: null,
      ownerUserId: 'user-2',
      state: OccurrenceStateValue.MISSED,
    });
    expect(dayOf(days, '2026-12-18')).toMatchObject({
      actions: [HistoryAction.UNDO],
      daysEarly: 1,
      state: OccurrenceStateValue.DONE,
    });
    expect(dayOf(days, '2026-12-21')).toMatchObject({
      actions: [HistoryAction.MARK_DONE, HistoryAction.SKIP],
      state: OccurrenceStateValue.MISSED,
    });
    expect(dayOf(days, '2026-12-23')).toMatchObject({
      actions: [HistoryAction.MARK_DONE, HistoryAction.SKIP],
      state: OccurrenceStateValue.OVERDUE,
    });
    expect(dayOf(days, '2026-12-25')).toMatchObject({
      actions: [],
      state: OccurrenceStateValue.PENDING,
    });
    expect(dayOf(days, '2026-12-08')).toEqual(
      expect.objectContaining({
        kind: HistoryDayKind.OFF_SCHEDULE,
        reason: HistoryOffScheduleReason.BEFORE_SCHEDULE_CHANGE,
        state: OccurrenceStateValue.DONE,
      }),
    );
    expect(dayOf(days, '2026-12-08')).not.toHaveProperty('actions');
  });

  it('SHOULD NOT list an unmarked due date before the count-from day as a DUE day', async () => {
    found();

    const { days } = await setup.execute(base);

    expect(
      days
        .filter((day) => day.kind === HistoryDayKind.DUE)
        .every((day) => day.date >= '2026-12-10'),
    ).toBe(true);
    expect(dayOf(days, '2026-12-07')).toBeUndefined();
  });

  it('SHOULD show the planned days after today only in the current month', async () => {
    found();

    const { days } = await setup.execute(base);

    expect(days.some((day) => day.date === '2026-12-30')).toBe(true);
    expect((await setup.execute({ ...base, month: '2026-11' })).days.length).toBe(0);
  });

  it('SHOULD let the stored turn of a mark win over the computed owner', async () => {
    found(family, taskFixture({ ...trash, assigneeIds: ['user-1'], scheduleChangedOn: null }));
    spies.findTaskMarks.mockResolvedValue([
      mark('2026-12-21', { doneById: 'user-3', turnUserId: 'user-2' }),
    ]);

    const { days } = await setup.execute(base);

    expect(dayOf(days, '2026-12-21')).toMatchObject({ ownerUserId: 'user-2' });
  });

  it('SHOULD read the overrides of the month only for a family task with an owner', async () => {
    found(family);
    swaps.findOverridesForTask.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-16', taskId: 'task-1', userId: 'user-3' }),
    ]);

    const { days } = await setup.execute(base);

    expect(swaps.findOverridesForTask).toHaveBeenCalledWith('task-1', '2026-12-01', '2026-12-31');
    expect(dayOf(days, '2026-12-16')).toMatchObject({ ownerUserId: 'user-3' });

    swaps.findOverridesForTask.mockClear();
    found(routineFixture());
    await setup.execute(base);
    found(family, taskFixture({ assigneeIds: ['user-1', 'user-2'], startDate: '2026-11-02' }));
    await setup.execute(base);

    expect(swaps.findOverridesForTask).not.toHaveBeenCalled();
  });

  it('SHOULD follow a rotation for the owner of each date', async () => {
    found(
      family,
      taskFixture({
        assigneeIds: [],
        assignmentMode: RoutineAssignmentMode.ROTATION,
        rotation: rotationOf(['user-1', 'user-2']),
        startDate: '2026-12-21',
      }),
    );

    const { days, userIds } = await setup.execute(base);

    expect(dayOf(days, '2026-12-21')).toMatchObject({ ownerUserId: 'user-1' });
    expect(dayOf(days, '2026-12-23')).toMatchObject({ ownerUserId: 'user-2' });
    expect(userIds).toEqual(['user-1', 'user-2']);
  });

  it('SHOULD freeze an archived task: read only, no actions, month at the archive date', async () => {
    found(
      routineFixture(),
      taskFixture({
        archivedAt: new Date('2026-11-30T15:00:00.000Z'),
        frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
        startDate: '2026-11-20',
      }),
    );
    spies.findTaskMarks.mockResolvedValue([mark('2026-11-27')]);

    const data = await setup.execute(base);

    expect(data.readOnly).toBe(true);
    expect(data.month).toBe('2026-11');
    expect(data.range.lastMonth).toBe('2026-11');
    expect(data.days.every((day) => day.actions === undefined || day.actions.length === 0)).toBe(
      true,
    );
    expect(data.days[data.days.length - 1].date).toBe('2026-11-30');
    expect(data.window.countUntil).toBe('2026-11-30');
  });

  it('SHOULD read an archived family as read only AND a personal routine without doers', async () => {
    found(routineFixture());
    spies.findTaskMarks.mockResolvedValue([mark('2026-12-21')]);

    const personal = await setup.execute(base);

    expect(personal.stats).toMatchObject({ coveredCount: null, doers: null });
    expect(personal.readOnly).toBe(false);

    found(family);

    const readOnly = await setup.execute({
      ...base,
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
    });

    expect(readOnly.readOnly).toBe(true);
    expect(readOnly.stats?.doers).toEqual([{ count: 1, userId: 'user-2' }]);
  });

  it('SHOULD collect the ids to name: marks, owners, assignees AND doers', async () => {
    found(family);
    spies.findTaskMarks.mockResolvedValue([
      mark('2026-12-21', { markedById: 'user-4', turnUserId: 'user-3' }),
    ]);

    const { userIds } = await setup.execute(base);

    expect(userIds).toEqual(['user-2', 'user-3', 'user-4']);
  });

  it('SHOULD list only the marked days of a TIMES_PER_WEEK task, with UNDO inside the window', async () => {
    found(
      family,
      taskFixture({
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
        startDate: '2026-11-02',
      }),
    );
    spies.findTaskMarks.mockResolvedValue([
      mark('2026-12-22'),
      mark('2026-12-02', { status: RoutineMarkStatus.SKIPPED }),
    ]);

    const { days, stats } = await setup.execute(base);

    expect(days.map((day) => [day.date, day.state, day.actions])).toEqual([
      ['2026-12-02', OccurrenceStateValue.SKIPPED, []],
      ['2026-12-22', OccurrenceStateValue.DONE, [HistoryAction.UNDO]],
    ]);
    expect(stats?.period.unit).toBe('WEEK');
  });
});
