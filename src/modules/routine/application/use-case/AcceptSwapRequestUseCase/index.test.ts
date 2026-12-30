import {
  dailyTaskFixture,
  familyRoutineFixture,
  overrideFixture,
  SWAP_ACCESS,
  SWAP_CLOCK,
  SWAP_NOW,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineSwapKind, RoutineSwapStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { locks, marks, setup, swaps, tx } from './index.mocks';

const MEMBERS = ['user-1', 'user-2', 'user-3'];
const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  id: 'request-1',
  loadMemberIds: async () => MEMBERS,
  now: SWAP_NOW,
  userId: 'user-2',
};

function found(tasks: Record<string, RoutineTaskEntity>): void {
  marks.findTaskForMark.mockImplementation(async (id: string) =>
    tasks[id] ? { routine: familyRoutineFixture(), task: tasks[id] } : null,
  );
}
function request(overrides = {}) {
  const value = swapRequestFixture(overrides);

  swaps.findRequest.mockResolvedValue(value);
  tx.findRequest.mockResolvedValue(value);

  return value;
}

beforeEach(() => {
  found({
    'task-1': dailyTaskFixture('task-1', 'user-1'),
    'task-2': dailyTaskFixture('task-2', 'user-2'),
  });
  tx.resolveRequest.mockImplementation(async (id: string, patch: object) =>
    swapRequestFixture({ id, ...patch }),
  );
  tx.upsertOverride.mockImplementation(async (write: object) => overrideFixture({ ...write }));
});

describe('AcceptSwapRequestUseCase', () => {
  it('SHOULD accept a PASS by its target: the override goes to the acceptor, the request is ACCEPTED', async () => {
    request();

    const result = await setup.execute(base);

    expect(locks).toEqual([['task-1']]);
    expect(tx.upsertOverride).toHaveBeenCalledWith({
      changedAt: SWAP_NOW,
      changedById: 'user-2',
      dueDate: '2026-12-25',
      previousUserId: 'user-1',
      reason: null,
      requestId: 'request-1',
      source: 'REQUEST',
      taskId: 'task-1',
      userId: 'user-2',
    });
    expect(tx.resolveRequest).toHaveBeenCalledWith('request-1', {
      resolution: null,
      resolvedAt: SWAP_NOW,
      resolvedById: 'user-2',
      status: RoutineSwapStatus.ACCEPTED,
    });
    expect(result.item.status).toBe('ACCEPTED');
    expect(result.overrides).toHaveLength(1);
    expect(result.memberIds).toEqual(MEMBERS);
  });

  it('SHOULD let any joined member but the requester accept an open request', async () => {
    request({ targetUserId: null });

    await expect(setup.execute({ ...base, userId: 'user-3' })).resolves.toBeDefined();
    expect(tx.upsertOverride).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-3' }));
  });

  it('SHOULD write two overrides for a SWAP in one lock: main to the acceptor, counterpart to the requester', async () => {
    request({
      kind: RoutineSwapKind.SWAP,
      swapDueDate: '2026-12-26',
      swapTaskId: 'task-2',
      targetUserId: 'user-2',
    });

    const result = await setup.execute(base);

    expect(tx.upsertOverride).toHaveBeenCalledTimes(2);
    expect(tx.upsertOverride).toHaveBeenCalledWith(
      expect.objectContaining({
        dueDate: '2026-12-25',
        previousUserId: 'user-1',
        taskId: 'task-1',
        userId: 'user-2',
      }),
    );
    expect(tx.upsertOverride).toHaveBeenCalledWith(
      expect.objectContaining({
        dueDate: '2026-12-26',
        previousUserId: 'user-2',
        taskId: 'task-2',
        userId: 'user-1',
      }),
    );
    expect(result.overrides).toHaveLength(2);
  });

  it('SHOULD take the locks of both tasks in the input order the repository sorts (descending ids are passed as stored)', async () => {
    found({
      'task-2': dailyTaskFixture('task-2', 'user-2'),
      'task-9': dailyTaskFixture('task-9', 'user-1'),
    });
    request({
      kind: RoutineSwapKind.SWAP,
      swapDueDate: '2026-12-26',
      swapTaskId: 'task-2',
      targetUserId: 'user-2',
      taskId: 'task-9',
    });

    await setup.execute(base);

    // The repository sorts ascending and de-duplicates (its own test); the use case hands over both ids.
    expect(locks).toEqual([['task-9', 'task-2']]);
  });

  it('SHOULD delete the override instead of writing one when the new owner is the computed owner (swapping back)', async () => {
    // The acceptor is the assignee already: an override of the requester on that date is undone.
    found({ 'task-1': dailyTaskFixture('task-1', 'user-2') });
    tx.findOverride.mockResolvedValue(
      overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'user-1' }),
    );
    request();

    const result = await setup.execute(base);

    expect(tx.deleteOverride).toHaveBeenCalledWith('task-1', '2026-12-25');
    expect(tx.upsertOverride).not.toHaveBeenCalled();
    expect(result.overrides).toEqual([]);
    expect(result.item.status).toBe('ACCEPTED');
  });

  it('SHOULD answer NOT_OPEN with the status for a resolved request AND for an expired one', async () => {
    request({ status: RoutineSwapStatus.CANCELLED });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_NOT_OPEN',
      details: { status: 'CANCELLED' },
      status: 409,
    });

    request({ expiresAt: SWAP_NOW });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_NOT_OPEN',
      details: { status: 'EXPIRED' },
      status: 409,
    });
    expect(tx.expireDue).toHaveBeenCalled();
    expect(tx.upsertOverride).not.toHaveBeenCalled();
  });

  it('SHOULD answer STALE when the occurrence was marked, its owner changed or the task is gone, writing nothing', async () => {
    request();
    tx.markState.mockResolvedValue(markFixture({ dueDate: '2026-12-25' }));
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_STALE',
      status: 409,
    });

    tx.markState.mockResolvedValue(null);
    tx.findOverride.mockResolvedValue(
      overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'user-3' }),
    );
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_STALE',
    });

    tx.findOverride.mockResolvedValue(null);
    marks.findTaskForMark.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_STALE',
    });
    expect(tx.upsertOverride).not.toHaveBeenCalled();
    expect(tx.resolveRequest).not.toHaveBeenCalled();
  });

  it('SHOULD answer STALE and write nothing when the counterpart was marked or reassigned', async () => {
    request({
      kind: RoutineSwapKind.SWAP,
      swapDueDate: '2026-12-26',
      swapTaskId: 'task-2',
      targetUserId: 'user-2',
    });
    tx.markState.mockImplementation(async (taskId: string) =>
      taskId === 'task-2' ? markFixture({ dueDate: '2026-12-26', taskId: 'task-2' }) : null,
    );
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_STALE',
    });

    tx.markState.mockResolvedValue(null);
    found({
      'task-1': dailyTaskFixture('task-1', 'user-1'),
      'task-2': dailyTaskFixture('task-2', 'user-3'),
    });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_STALE',
    });
    expect(tx.upsertOverride).not.toHaveBeenCalled();
    expect(tx.resolveRequest).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for the requester, a non-target of a personal request, a stranger, a dismisser AND a missing request', async () => {
    request();
    await expect(failure(setup.execute({ ...base, userId: 'user-1' }))).resolves.toMatchObject({
      status: 404,
    });
    await expect(failure(setup.execute({ ...base, userId: 'user-3' }))).resolves.toMatchObject({
      status: 404,
    });

    request({ targetUserId: null });
    await expect(
      failure(setup.execute({ ...base, loadMemberIds: async () => ['user-1'] })),
    ).resolves.toMatchObject({ status: 404 });
    await expect(failure(setup.execute({ ...base, userId: 'user-1' }))).resolves.toMatchObject({
      status: 404,
    });

    tx.dismissals.mockResolvedValue(['user-2']);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    swaps.findRequest.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    request({ familyId: 'fam-other' });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });
  });

  it('SHOULD answer 422 on an archived family', async () => {
    request();

    await expect(
      failure(
        setup.execute({
          ...base,
          accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        }),
      ),
    ).resolves.toMatchObject({ status: 422 });
  });
});
