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
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineFrequencyKind, RoutineTimeKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { locks, marks, setup, tx } from './index.mocks';

const MEMBERS = ['user-1', 'user-2', 'user-3'];
const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  dueDate: '2026-12-25',
  loadMemberIds: async () => MEMBERS,
  now: SWAP_NOW,
  ownerUserId: 'user-2',
  taskId: 'task-1',
  userId: 'user-3',
};

function found(task: RoutineTaskEntity, routine = familyRoutineFixture()): void {
  marks.findTaskForMark.mockResolvedValue({ routine, task });
}

beforeEach(() => {
  found(dailyTaskFixture('task-1', 'user-1'));
  tx.upsertOverride.mockImplementation(async (write: object) => overrideFixture({ ...write }));
  tx.resolveRequest.mockImplementation(async (id: string, patch: object) =>
    swapRequestFixture({ id, ...patch }),
  );
});

describe('SetOccurrenceOwnerUseCase', () => {
  it('SHOULD let any member change a single-assignee occurrence: a DIRECT override with the previous owner and the reason', async () => {
    const result = await setup.execute({ ...base, reason: '  agreed in person ' });

    expect(locks).toEqual([['task-1']]);
    expect(tx.upsertOverride).toHaveBeenCalledWith({
      changedAt: SWAP_NOW,
      changedById: 'user-3',
      dueDate: '2026-12-25',
      previousUserId: 'user-1',
      reason: 'agreed in person',
      requestId: null,
      source: 'DIRECT',
      taskId: 'task-1',
      userId: 'user-2',
    });
    expect(result).toMatchObject({ changed: true, familyId: 'fam-1', previousUserId: 'user-1' });
    expect(result.override).toMatchObject({ userId: 'user-2' });
  });

  it('SHOULD change a rotation occurrence (previous = the turn of that date)', async () => {
    found(rotationTaskFixture('task-1', ['user-1', 'user-2', 'user-3']));

    // 2026-12-25: 21 user-1, 22 user-2, 23 user-3, 24 user-1, 25 user-2.
    const result = await setup.execute({ ...base, ownerUserId: 'user-3' });

    expect(result.previousUserId).toBe('user-2');
    expect(tx.upsertOverride).toHaveBeenCalledWith(
      expect.objectContaining({ previousUserId: 'user-2', userId: 'user-3' }),
    );
  });

  it('SHOULD delete the override and answer null when the computed owner is chosen', async () => {
    tx.findOverride.mockResolvedValue(
      overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'user-2' }),
    );

    const result = await setup.execute({ ...base, ownerUserId: 'user-1' });

    expect(tx.deleteOverride).toHaveBeenCalledWith('task-1', '2026-12-25');
    expect(tx.upsertOverride).not.toHaveBeenCalled();
    expect(result).toMatchObject({ changed: true, override: null, previousUserId: 'user-2' });
  });

  it('SHOULD be a no-op returning the row when the owner already is the one asked for', async () => {
    const row = overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'user-2' });

    tx.findOverride.mockResolvedValue(row);
    tx.openRequestsOn.mockResolvedValue([swapRequestFixture()]);

    const result = await setup.execute(base);

    expect(result).toMatchObject({ changed: false, override: row });
    expect(tx.upsertOverride).not.toHaveBeenCalled();
    expect(tx.resolveRequest).not.toHaveBeenCalled();
  });

  it('SHOULD be a no-op when the computed owner is asked for and no override exists', async () => {
    await expect(setup.execute({ ...base, ownerUserId: 'user-1' })).resolves.toMatchObject({
      changed: false,
      override: null,
    });
    expect(tx.deleteOverride).not.toHaveBeenCalled();
  });

  it('SHOULD cancel the OPEN requests on the occurrence as SUPERSEDED in the same lock', async () => {
    tx.openRequestsOn.mockResolvedValue([
      swapRequestFixture({ id: 'main' }),
      swapRequestFixture({ id: 'side' }),
    ]);

    const result = await setup.execute(base);

    expect(tx.resolveRequest).toHaveBeenCalledWith('main', {
      resolution: 'SUPERSEDED',
      resolvedAt: SWAP_NOW,
      resolvedById: 'user-3',
      status: 'CANCELLED',
    });
    expect(result.superseded.map((request) => request.id)).toEqual(['main', 'side']);
  });

  it('SHOULD refuse an owner who is not a member (OWNER_NOT_MEMBER) AND a reason over 200 characters', async () => {
    await expect(
      failure(setup.execute({ ...base, ownerUserId: 'stranger' })),
    ).resolves.toMatchObject({
      code: 'OWNER_NOT_MEMBER',
      status: 422,
    });
    await expect(
      failure(setup.execute({ ...base, reason: 'a'.repeat(201) })),
    ).resolves.toMatchObject({ code: 'MESSAGE_TOO_LONG' });
    await expect(setup.execute({ ...base, reason: 'a'.repeat(200) })).resolves.toBeDefined();
  });

  it('SHOULD refuse a marked occurrence with the reason MARKED', async () => {
    tx.markState.mockResolvedValue(markFixture({ dueDate: '2026-12-25' }));

    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_NOT_ALLOWED',
      details: { reason: 'MARKED' },
    });
  });

  it('SHOULD refuse a missed occurrence with SWAP_NOT_ALLOWED MISSED (spec 179)', async () => {
    await expect(failure(setup.execute({ ...base, dueDate: '2026-12-22' }))).resolves.toMatchObject(
      {
        code: 'SWAP_NOT_ALLOWED',
        details: { reason: 'MISSED' },
      },
    );
  });

  it('SHOULD allow today - 7 and an overdue date AND refuse today - 8 and today + 15', async () => {
    // Spec 179: a daily task is MISSED once the next day arrived, so the range is checked on ONCE occurrences (OVERDUE forever).
    for (const dueDate of ['2026-12-16', '2026-12-22']) {
      found({
        ...dailyTaskFixture('task-1', 'user-1'),
        frequency: { kind: RoutineFrequencyKind.ONCE },
        startDate: dueDate,
      });
      await expect(setup.execute({ ...base, dueDate })).resolves.toBeDefined();
    }

    found(dailyTaskFixture('task-1', 'user-1'));
    await expect(failure(setup.execute({ ...base, dueDate: '2026-12-15' }))).resolves.toMatchObject(
      {
        details: { reason: 'OUT_OF_RANGE' },
      },
    );
    await expect(failure(setup.execute({ ...base, dueDate: '2027-01-07' }))).resolves.toMatchObject(
      {
        details: { reason: 'OUT_OF_RANGE' },
      },
    );
  });

  it('SHOULD refuse TIMES_PER_WEEK, several assignees, a personal routine AND a task not due that day', async () => {
    found(
      dailyTaskFixture('task-1', 'user-1', {
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 },
      }),
    );
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      details: { reason: 'TIMES_PER_WEEK' },
    });

    found(dailyTaskFixture('task-1', 'user-1', { assigneeIds: ['user-1', 'user-2'] }));
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      details: { reason: 'ASSIGNMENT_MODE' },
    });

    found(
      dailyTaskFixture('task-1', 'user-1'),
      routineFixture({ owner: OwnerType.USER, ownerId: 'user-1' }),
    );
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      details: { reason: 'NOT_FAMILY' },
    });

    found(dailyTaskFixture('task-1', 'user-1', { endDate: '2026-12-24' }));
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'MARK_DATE_NOT_DUE',
    });
  });

  it('SHOULD answer 404, 422 on an archived family and TASK_ARCHIVED', async () => {
    marks.findTaskForMark.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    found(dailyTaskFixture('task-1', 'user-1'));
    await expect(
      failure(
        setup.execute({
          ...base,
          accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        }),
      ),
    ).resolves.toMatchObject({ status: 422 });

    found(dailyTaskFixture('task-1', 'user-1', { archivedAt: new Date() }));
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ code: 'TASK_ARCHIVED' });
  });

  it('SHOULD read the override owner as the current owner (change from an earlier override)', async () => {
    tx.findOverride.mockResolvedValue(
      overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'user-3' }),
    );

    const result = await setup.execute(base);

    expect(result.previousUserId).toBe('user-3');
    expect(tx.upsertOverride).toHaveBeenCalledWith(
      expect.objectContaining({ previousUserId: 'user-3' }),
    );
  });

  it('SHOULD ignore the time of the task (an EXACT occurrence already late today is still changeable)', async () => {
    found(
      dailyTaskFixture('task-1', 'user-1', {
        time: { kind: RoutineTimeKind.EXACT, time: '08:00' },
      }),
    );

    await expect(setup.execute({ ...base, dueDate: '2026-12-23' })).resolves.toMatchObject({
      changed: true,
    });
  });

  it('SHOULD answer SWAP_REQUEST_STALE when the task is gone inside the lock', async () => {
    marks.findTaskForMark
      .mockResolvedValueOnce({
        routine: familyRoutineFixture(),
        task: dailyTaskFixture('task-1', 'user-1'),
      })
      .mockResolvedValueOnce(null);

    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_STALE',
    });
  });

  it('SHOULD default the clock to the current time when no now is given', async () => {
    const withoutNow = { ...base, now: undefined };

    await expect(setup.execute(withoutNow)).resolves.toBeDefined();
  });
});
