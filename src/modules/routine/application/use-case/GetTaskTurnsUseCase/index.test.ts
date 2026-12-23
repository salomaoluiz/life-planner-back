import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import {
  dailyTaskFixture,
  familyRoutineFixture,
  overrideFixture,
  rotationTaskFixture,
  SWAP_ACCESS,
  SWAP_CLOCK,
  SWAP_NOW,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { marks, setup, swaps } from './index.mocks';

const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  now: SWAP_NOW,
  taskId: 'task-1',
  userId: 'user-1',
};

function task(overrides = {}) {
  return dailyTaskFixture('task-1', 'user-1', {
    endDate: '2026-12-26',
    startDate: '2026-12-24',
    ...overrides,
  });
}

describe('GetTaskTurnsUseCase', () => {
  beforeEach(() => {
    marks.findTaskForMark.mockResolvedValue({ routine: familyRoutineFixture(), task: task() });
  });

  it('SHOULD list only the due dates of the range with the owner after overrides, the header AND at most 4 reads', async () => {
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'user-2' }),
    ]);

    const result = await setup.execute(base);

    expect(result.task).toEqual({
      familyId: 'fam-1',
      id: 'task-1',
      name: 'task-1',
      routineId: 'routine-1',
      routineName: 'House',
      time: { kind: 'EXACT', time: '20:00' },
      weight: 2,
    });
    expect(result.items.map((item) => [item.dueDate, item.ownerUserId, item.canRequest])).toEqual([
      ['2026-12-24', 'user-1', true],
      ['2026-12-25', 'user-2', false],
      ['2026-12-26', 'user-1', true],
    ]);
    expect(result.items[1].override).toMatchObject({ userId: 'user-2' });
    expect(marks.findTaskForMark).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(['task-1'], '2026-12-23', '2027-01-06');
    expect(marks.findMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findRequestsForFamilies).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read a single date with from = to', async () => {
    const result = await setup.execute({ ...base, from: '2026-12-25', to: '2026-12-25' });

    expect(result.items.map((item) => item.dueDate)).toEqual(['2026-12-25']);
  });

  it('SHOULD carry the viewer request as main side AND hide canRequest while a request holds the date', async () => {
    swaps.findRequestsForFamilies.mockResolvedValue({
      dismissed: new Map(),
      requests: [
        swapRequestFixture({ dueDate: '2026-12-24', expiresAt: new Date('2026-12-24T23:00:00Z') }),
      ],
    });

    const result = await setup.execute(base);

    expect(result.items[0].request?.id).toBe('request-1');
    expect(result.items[0].canRequest).toBe(false);
    expect(result.items[1].request).toBeNull();
  });

  it('SHOULD show the stored turn of a marked date AND not offer a request on it', async () => {
    marks.findMarks.mockResolvedValue([
      markFixture({ dueDate: '2026-12-25', taskId: 'task-1', turnUserId: 'user-3' }),
    ]);

    const result = await setup.execute(base);

    expect(result.items[1]).toMatchObject({ canRequest: false, ownerUserId: 'user-3' });
  });

  it('SHOULD follow the rotation turn', async () => {
    marks.findTaskForMark.mockResolvedValue({
      routine: familyRoutineFixture(),
      task: {
        ...rotationTaskFixture('task-1', ['user-1', 'user-2']),
        endDate: '2026-12-25',
        startDate: '2026-12-24',
      },
    });

    const result = await setup.execute(base);

    expect(result.items.map((item) => item.ownerUserId)).toEqual(['user-1', 'user-2']);
  });

  it('SHOULD answer a personal task: no request read, the owner null for several assignees', async () => {
    marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ owner: OwnerType.USER, ownerId: 'user-1' }),
      task: task({ assigneeIds: ['user-1', 'user-2'] }),
    });

    const result = await setup.execute(base);

    expect(result.task.familyId).toBeNull();
    expect(result.items.every((item) => item.ownerUserId === null && !item.canRequest)).toBe(true);
    expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();
  });

  it('SHOULD return no items for a TIMES_PER_WEEK task and for a range without due dates', async () => {
    marks.findTaskForMark.mockResolvedValue({
      routine: familyRoutineFixture(),
      task: task({ frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 } }),
    });
    expect((await setup.execute(base)).items).toEqual([]);

    marks.findTaskForMark.mockResolvedValue({ routine: familyRoutineFixture(), task: task() });
    expect((await setup.execute({ ...base, from: '2026-12-28', to: '2026-12-30' })).items).toEqual(
      [],
    );
    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a range outside [today - 7, today + 14] with DATE_OUT_OF_RANGE', async () => {
    for (const range of [
      { from: '2026-12-15' },
      { to: '2027-01-07' },
      { from: '2026-12-26', to: '2026-12-25' },
    ]) {
      await expect(failure(setup.execute({ ...base, ...range }))).resolves.toMatchObject({
        code: 'DATE_OUT_OF_RANGE',
        status: 422,
      });
    }

    await expect(
      setup.execute({ ...base, from: '2026-12-16', to: '2027-01-06' }),
    ).resolves.toBeDefined();
  });

  it('SHOULD answer 404 for an unreadable task', async () => {
    marks.findTaskForMark.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    marks.findTaskForMark.mockResolvedValue({
      routine: familyRoutineFixture({ ownerId: 'fam-other' }),
      task: task(),
    });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });
  });
});
