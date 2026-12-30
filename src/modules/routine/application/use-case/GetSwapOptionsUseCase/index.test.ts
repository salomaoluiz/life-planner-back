import { DayTask } from '@routine/domain/entity/DayTask';
import {
  dailyTaskFixture,
  overrideFixture,
  rotationTaskFixture,
  SWAP_ACCESS,
  SWAP_CLOCK,
  SWAP_NOW,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineFrequencyKind, RoutineTimeKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { marks, setup, swaps } from './index.mocks';

const MEMBERS = ['user-1', 'user-2', 'user-3'];
const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  familyId: 'fam-1',
  loadMemberIds: async () => MEMBERS,
  now: SWAP_NOW,
  targetUserId: 'user-2',
  userId: 'user-1',
};
const family = {
  archived: false,
  color: '#4F5BD5',
  icon: 'clock-outline',
  id: 'routine-1',
  name: 'House',
  ownerId: 'fam-1',
  ownerType: OwnerType.FAMILY,
};

function dayTask(id: string, assignee: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({ ...dailyTaskFixture(id, assignee, overrides), routine: family });
}

describe('GetSwapOptionsUseCase', () => {
  it('SHOULD list only the target requestable occurrences of the next 14 days by date then task name, with exactly four reads', async () => {
    marks.findFamilyTasks.mockResolvedValue([
      dayTask('zeta', 'user-2', { endDate: '2026-12-25', name: 'Zeta', startDate: '2026-12-24' }),
      dayTask('alpha', 'user-2', { endDate: '2026-12-25', name: 'Alpha', startDate: '2026-12-24' }),
      dayTask('mine', 'user-1'),
    ]);

    const options = await setup.execute(base);

    expect(options.map((option) => [option.dueDate, option.taskName])).toEqual([
      ['2026-12-24', 'Alpha'],
      ['2026-12-24', 'Zeta'],
      ['2026-12-25', 'Alpha'],
      ['2026-12-25', 'Zeta'],
    ]);
    expect(options[0]).toEqual({
      dueDate: '2026-12-24',
      routineId: 'routine-1',
      routineName: 'House',
      taskId: 'alpha',
      taskName: 'Alpha',
      time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
      weight: 2,
    });
    expect(marks.findFamilyTasks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(marks.findMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findRequestsForFamilies).toHaveBeenCalledTimes(1);
  });

  it('SHOULD cap the list at 60 rows', async () => {
    marks.findFamilyTasks.mockResolvedValue(
      Array.from({ length: 6 }, (_, index) => dayTask(`t${index}`, 'user-2')),
    );

    expect(await setup.execute(base)).toHaveLength(60);
  });

  it('SHOULD include the dates the target owns by an override AND leave the ones the override moved away', async () => {
    marks.findFamilyTasks.mockResolvedValue([
      dayTask('t1', 'user-1', { endDate: '2026-12-24', startDate: '2026-12-24' }),
      dayTask('t2', 'user-2', { endDate: '2026-12-24', startDate: '2026-12-24' }),
    ]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-24', taskId: 't1', userId: 'user-2' }),
      overrideFixture({ dueDate: '2026-12-24', taskId: 't2', userId: 'user-3' }),
    ]);

    const options = await setup.execute(base);

    expect(options.map((option) => [option.taskId, option.dueDate])).toEqual([
      ['t1', '2026-12-24'],
    ]);
  });

  it('SHOULD leave out marked occurrences, overdue ones, TIMES_PER_WEEK, tasks without an owner AND occurrences in an OPEN request', async () => {
    marks.findFamilyTasks.mockResolvedValue([
      dayTask('marked', 'user-2', { endDate: '2026-12-24', startDate: '2026-12-24' }),
      dayTask('late', 'user-2', {
        endDate: '2026-12-23',
        startDate: '2026-12-23',
        time: { kind: RoutineTimeKind.EXACT, time: '08:00' },
      }),
      dayTask('weekly', 'user-2', {
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 },
      }),
      dayTask('several', 'user-2', {
        assigneeIds: ['user-2', 'user-3'],
        endDate: '2026-12-24',
        startDate: '2026-12-24',
      }),
      dayTask('held', 'user-2', { endDate: '2026-12-24', startDate: '2026-12-24' }),
      dayTask('side', 'user-2', { endDate: '2026-12-24', startDate: '2026-12-24' }),
    ]);
    marks.findMarks.mockResolvedValue([markFixture({ dueDate: '2026-12-24', taskId: 'marked' })]);
    swaps.findRequestsForFamilies.mockResolvedValue({
      dismissed: new Map(),
      requests: [
        swapRequestFixture({ dueDate: '2026-12-24', requesterId: 'user-2', taskId: 'held' }),
        swapRequestFixture({
          dueDate: '2026-12-30',
          id: 'r2',
          kind: 'SWAP' as never,
          requesterId: 'user-3',
          swapDueDate: '2026-12-24',
          swapTaskId: 'side',
          targetUserId: 'user-2',
          taskId: 'other',
        }),
      ],
    });

    expect(await setup.execute(base)).toEqual([]);
  });

  it('SHOULD include rotation occurrences whose turn is the target', async () => {
    marks.findFamilyTasks.mockResolvedValue([
      dayTaskFixture({
        ...rotationTaskFixture('rot', ['user-1', 'user-2']),
        endDate: '2026-12-26',
        routine: family,
      }),
    ]);

    // 22 -> user-2, 24 -> user-2, 26 -> user-2 (the 22nd is past).
    expect((await setup.execute(base)).map((option) => option.dueDate)).toEqual([
      '2026-12-24',
      '2026-12-26',
    ]);
  });

  it('SHOULD return an empty list when nothing matches', async () => {
    expect(await setup.execute(base)).toEqual([]);
  });

  it('SHOULD answer 403 for an unreadable family or a viewer who is not a member AND SWAP_TARGET_INVALID for a bad target', async () => {
    await expect(
      failure(
        setup.execute({
          ...base,
          accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
        }),
      ),
    ).resolves.toMatchObject({ status: 403 });
    await expect(
      failure(setup.execute({ ...base, loadMemberIds: async () => ['user-2'] })),
    ).resolves.toMatchObject({ status: 403 });
    await expect(
      failure(setup.execute({ ...base, targetUserId: 'stranger' })),
    ).resolves.toMatchObject({
      code: 'SWAP_TARGET_INVALID',
      status: 422,
    });
    await expect(
      failure(setup.execute({ ...base, targetUserId: 'user-1' })),
    ).resolves.toMatchObject({
      code: 'SWAP_TARGET_INVALID',
    });
  });
});
