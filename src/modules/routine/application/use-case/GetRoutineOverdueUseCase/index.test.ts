import { DayTask } from '@routine/domain/entity/DayTask';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const clock = { minutes: 600, today: '2026-12-23' };
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-2' },
];
const memberIdsByFamily = new Map([
  ['fam-1', ['user-1', 'user-2']],
  ['fam-2', ['user-1', 'user-3']],
]);
const base = { accessibleOwners, clock, memberIdsByFamily, userId: 'user-1' };
const daily: Pick<DayTask, 'frequency' | 'startDate'> = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-09-01',
};
// Every Tuesday: 2026-12-15 is overdue on the 23rd, the 22nd is its missed day... (the 22nd itself is a Tuesday and missed on the 29th).
const tuesday: Pick<DayTask, 'frequency' | 'startDate'> = {
  frequency: {
    interval: 1,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: RecurrenceUnit.WEEK,
    weekdays: [2],
  },
  startDate: '2026-09-01',
};
function family(familyId: string, id: string) {
  return {
    archived: false,
    color: '#4F5BD5',
    icon: 'clock-outline',
    id,
    name: 'House',
    ownerId: familyId,
    ownerType: OwnerType.FAMILY,
  };
}

describe('GetRoutineOverdueUseCase', () => {
  it('SHOULD load tasks, marks AND overrides once each', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({ ...tuesday, id: 'task-f', routine: family('fam-1', 'routine-f') }),
    ]);

    const result = await setup.execute(base);

    expect(spies.findDayTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-10-17', to: '2026-12-23' }),
    );
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(result.today).toBe('2026-12-23');
    expect(result.markWindowStart).toBe('2026-12-16');
    expect(result.routines.get('routine-f')).toMatchObject({ readOnly: false });
  });

  it('SHOULD skip the overrides read for a personal-only selection', async () => {
    spies.findDayTasks.mockResolvedValue([dayTaskFixture({ ...tuesday, id: 'task-p' })]);

    const result = await setup.execute({ ...base, accessibleOwners: [accessibleOwners[0]] });

    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
    expect(result.overdue).toHaveLength(1);
    expect(result.counts.mine).toBe(1);
  });

  it('SHOULD refuse an ownerId that is not accessible', async () => {
    await expect(setup.execute({ ...base, ownerId: 'fam-x' })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('SHOULD narrow by ownerId', async () => {
    spies.findDayTasks.mockResolvedValue([]);

    await setup.execute({ ...base, ownerId: 'fam-1' });

    expect(spies.findDayTasks).toHaveBeenCalledWith([
      { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
    ]);
  });

  it('SHOULD list a ONCE task of any age as overdue', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({
        frequency: { kind: RoutineFrequencyKind.ONCE },
        id: 'task-once',
        startDate: '2025-01-10',
      }),
    ]);

    const result = await setup.execute(base);

    expect(result.overdue.map((item) => item.dueDate)).toEqual(['2025-01-10']);
    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ onceTaskIds: ['task-once'] }),
    );
  });

  it('SHOULD alert only current members AND skip marked occurrences', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({
        ...daily,
        assigneeIds: ['user-2'],
        id: 'task-d',
        routine: family('fam-1', 'routine-f'),
      }),
      dayTaskFixture({
        ...daily,
        assigneeIds: ['user-3'],
        id: 'task-other',
        routine: family('fam-1', 'routine-f'),
      }),
    ]);
    spies.findMarks.mockResolvedValue([
      markFixture({ dueDate: '2026-12-22', taskId: 'task-other', turnUserId: 'user-3' }),
    ]);

    const result = await setup.execute(base);

    // user-3 is not a member of fam-1 (only of fam-2), so their task never alerts there.
    expect(result.alerts.map((alert) => `${alert.taskId}:${alert.userId}`)).toEqual([
      'task-d:user-2',
    ]);
    expect(result.counts.missed).toBeGreaterThan(0);
  });

  it('SHOULD mark the routine read-only for an archived family', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({ ...tuesday, id: 'task-old', routine: family('fam-old', 'routine-old') }),
    ]);

    const result = await setup.execute({
      ...base,
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' }],
    });

    expect(result.routines.get('routine-old')).toMatchObject({ readOnly: true });
  });

  it('SHOULD index the overrides by task and date AND treat a family without members as empty', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({
        ...tuesday,
        assigneeIds: ['user-2'],
        id: 'task-f',
        routine: family('fam-1', 'routine-f'),
      }),
    ]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-22', taskId: 'task-f', userId: 'user-3' }),
    ]);

    const result = await setup.execute({ ...base, memberIdsByFamily: new Map() });

    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(['task-f'], '2026-10-17', '2026-12-23');
    expect(
      [...result.overdue, ...result.missed].find((item) => item.dueDate === '2026-12-22'),
    ).toMatchObject({
      turnUserId: 'user-3',
    });
    expect(result.alerts).toEqual([]);
  });

  it('SHOULD register the routine of an alert whose task has nothing overdue or missed in the lists', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({
        assigneeIds: ['user-2'],
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 },
        id: 'task-w',
        routine: family('fam-1', 'routine-w'),
        startDate: '2026-09-01',
      }),
    ]);

    const result = await setup.execute({ ...base, now: new Date('2026-12-23T12:00:00.000Z') });

    expect(result.alerts.map((alert) => alert.taskId)).toEqual(['task-w']);
    expect(result.routines.get('routine-w')).toMatchObject({ readOnly: false });
  });
});
