import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import {
  dailyTaskFixture,
  familyRoutineFixture,
  rotationTaskFixture,
  SWAP_ACCESS,
  SWAP_CLOCK,
  SWAP_NOW,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineErrorCode, RoutineSwapKind, RoutineTimeKind } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { locks, marks, setup, swaps, tx } from './index.mocks';

const MEMBERS = ['user-1', 'user-2', 'user-3'];
const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  dueDate: '2026-12-25',
  kind: RoutineSwapKind.PASS,
  loadMemberIds: async () => MEMBERS,
  now: SWAP_NOW,
  taskId: 'task-1',
  timeZone: 'America/Sao_Paulo',
  userId: 'user-1',
};

async function failure(
  work: Promise<unknown>,
): Promise<{ code?: string; details?: unknown; status?: number }> {
  return work.then(
    () => ({}),
    (error: { getStatus?: () => number; response?: { code?: string; details?: unknown } }) => ({
      code: error.response?.code,
      details: error.response?.details,
      status: error.getStatus?.(),
    }),
  );
}
function found(
  tasks: Record<string, RoutineTaskEntity>,
  routines: Record<string, RoutineEntity> = {},
): void {
  marks.findTaskForMark.mockImplementation(async (id: string) =>
    tasks[id] ? { routine: routines[id] ?? familyRoutineFixture(), task: tasks[id] } : null,
  );
}

beforeEach(() => {
  found({ 'task-1': dailyTaskFixture('task-1', 'user-1') });
  tx.insertRequest.mockImplementation(async (write: object) => swapRequestFixture({ ...write }));
});

describe('CreateSwapRequestUseCase', () => {
  it('SHOULD create a PASS to one member under the lock of the task, expiring when the task becomes overdue', async () => {
    const item = await setup.execute({ ...base, targetUserId: 'user-2' });

    expect(locks).toEqual([['task-1']]);
    expect(tx.expireDue).toHaveBeenCalledWith(['task-1'], SWAP_NOW);
    expect(tx.insertRequest).toHaveBeenCalledWith({
      dueDate: '2026-12-25',
      // 20:00 in Sao Paulo (UTC-3) is 23:00Z.
      expiresAt: new Date('2026-12-25T23:00:00.000Z'),
      familyId: 'fam-1',
      kind: 'PASS',
      message: null,
      requesterId: 'user-1',
      swapDueDate: null,
      swapTaskId: null,
      targetUserId: 'user-2',
      taskId: 'task-1',
    });
    expect(item.id).toBe('request-1');
  });

  it('SHOULD create a PASS open to the family AND store the trimmed note', async () => {
    await setup.execute({ ...base, message: '  I will be late  ', targetUserId: null });

    expect(tx.insertRequest).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'I will be late', targetUserId: null }),
    );
  });

  it('SHOULD work for a rotation occurrence when the requester has the turn', async () => {
    found({ 'task-1': rotationTaskFixture('task-1', ['user-1', 'user-2', 'user-3']) });

    // 2026-12-24 is the 4th turn after the anchor (21 -> user-1, 22 -> user-2, 23 -> user-3, 24 -> user-1).
    await expect(
      setup.execute({ ...base, dueDate: '2026-12-24', targetUserId: null }),
    ).resolves.toBeDefined();
    await expect(
      failure(setup.execute({ ...base, dueDate: '2026-12-25', targetUserId: null })),
    ).resolves.toMatchObject({ code: 'SWAP_NOT_ALLOWED', details: { reason: 'NOT_OWNER' } });
  });

  it('SHOULD answer SWAP_TARGET_REQUIRED for a SWAP without target', async () => {
    await expect(
      failure(
        setup.execute({
          ...base,
          kind: RoutineSwapKind.SWAP,
          swapDueDate: '2026-12-26',
          swapTaskId: 'task-2',
        }),
      ),
    ).resolves.toMatchObject({ code: 'SWAP_TARGET_REQUIRED', status: 422 });
  });

  it('SHOULD answer SWAP_TARGET_INVALID for the requester or a user who is not a member', async () => {
    for (const targetUserId of ['user-1', 'stranger']) {
      await expect(failure(setup.execute({ ...base, targetUserId }))).resolves.toMatchObject({
        code: 'SWAP_TARGET_INVALID',
      });
    }

    expect(tx.insertRequest).not.toHaveBeenCalled();
  });

  it.each([
    [
      'NOT_FAMILY',
      { 'task-1': dailyTaskFixture('task-1', 'user-1') },
      { 'task-1': routineFixture({ owner: OwnerType.USER, ownerId: 'user-1' }) },
      {},
    ],
    [
      'ASSIGNMENT_MODE',
      { 'task-1': dailyTaskFixture('task-1', 'user-1', { assigneeIds: ['user-1', 'user-2'] }) },
      {},
      {},
    ],
    ['NOT_OWNER', { 'task-1': dailyTaskFixture('task-1', 'user-2') }, {}, {}],
    [
      'OUT_OF_RANGE',
      { 'task-1': dailyTaskFixture('task-1', 'user-1') },
      {},
      { dueDate: '2027-01-07' },
    ],
    [
      'OUT_OF_RANGE',
      { 'task-1': dailyTaskFixture('task-1', 'user-1') },
      {},
      { dueDate: '2026-12-22' },
    ],
  ])('SHOULD refuse with %s', async (reason, tasks, routines, extra) => {
    found(tasks, routines);

    await expect(
      failure(setup.execute({ ...base, targetUserId: 'user-2', ...extra })),
    ).resolves.toMatchObject({ code: 'SWAP_NOT_ALLOWED', details: { reason }, status: 422 });
  });

  it('SHOULD refuse a TIMES_PER_WEEK task, a marked occurrence AND an overdue occurrence', async () => {
    found({
      'task-1': dailyTaskFixture('task-1', 'user-1', {
        frequency: { kind: 'TIMES_PER_WEEK' as never, timesPerWeek: 2 },
      }),
    });
    await expect(failure(setup.execute({ ...base, targetUserId: null }))).resolves.toMatchObject({
      details: { reason: 'TIMES_PER_WEEK' },
    });

    found({ 'task-1': dailyTaskFixture('task-1', 'user-1') });
    tx.markState.mockResolvedValue(markFixture({ dueDate: '2026-12-25' }));
    await expect(failure(setup.execute({ ...base, targetUserId: null }))).resolves.toMatchObject({
      details: { reason: 'MARKED' },
    });

    tx.markState.mockResolvedValue(null);
    found({
      'task-1': dailyTaskFixture('task-1', 'user-1', {
        time: { kind: RoutineTimeKind.EXACT, time: '08:00' },
      }),
    });
    await expect(
      failure(setup.execute({ ...base, dueDate: '2026-12-23', targetUserId: null })),
    ).resolves.toMatchObject({ details: { reason: 'OVERDUE' } });
  });

  it('SHOULD refuse an occurrence already in an OPEN request (as the main side)', async () => {
    tx.openRequestsOn.mockResolvedValue([swapRequestFixture()]);

    await expect(failure(setup.execute({ ...base, targetUserId: null }))).resolves.toMatchObject({
      details: { reason: 'ALREADY_REQUESTED' },
    });
  });

  it('SHOULD allow a second request for the same occurrence after the first was refused or cancelled', async () => {
    // Refused and cancelled requests are not OPEN, so `openRequestsOn` does not list them.
    tx.openRequestsOn.mockResolvedValue([]);

    await expect(setup.execute({ ...base, targetUserId: 'user-2' })).resolves.toBeDefined();
  });

  it('SHOULD create a SWAP locking both tasks in id order, expiring with the earlier occurrence', async () => {
    found({
      'task-0': dailyTaskFixture('task-0', 'user-2', {
        time: { kind: RoutineTimeKind.PERIOD, period: 'MORNING' as never },
      }),
      'task-1': dailyTaskFixture('task-1', 'user-1'),
    });

    await setup.execute({
      ...base,
      kind: RoutineSwapKind.SWAP,
      swapDueDate: '2026-12-24',
      swapTaskId: 'task-0',
      targetUserId: 'user-2',
    });

    expect(locks).toEqual([['task-1', 'task-0']]);
    expect(tx.insertRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        // The counterpart (morning of the 24th, ends 12:00 = 15:00Z) is earlier than 20:00 of the 25th.
        expiresAt: new Date('2026-12-24T15:00:00.000Z'),
        kind: 'SWAP',
        swapDueDate: '2026-12-24',
        swapTaskId: 'task-0',
        targetUserId: 'user-2',
      }),
    );
  });

  describe('counterpart', () => {
    const swap = {
      ...base,
      kind: RoutineSwapKind.SWAP,
      swapDueDate: '2026-12-26',
      swapTaskId: 'task-2',
      targetUserId: 'user-2',
    };

    beforeEach(() => {
      found({
        'task-1': dailyTaskFixture('task-1', 'user-1'),
        'task-2': dailyTaskFixture('task-2', 'user-2'),
      });
    });

    it('SHOULD accept a counterpart owned by the target', async () => {
      await expect(setup.execute(swap)).resolves.toBeDefined();
    });

    it('SHOULD refuse the same task on another date when it is the requester own occurrence', async () => {
      await expect(
        failure(setup.execute({ ...swap, swapDueDate: '2026-12-26', swapTaskId: 'task-1' })),
      ).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
        details: { reason: 'NOT_OWNER' },
      });
    });

    it('SHOULD refuse a counterpart whose owner is not the target', async () => {
      found({
        'task-1': dailyTaskFixture('task-1', 'user-1'),
        'task-2': dailyTaskFixture('task-2', 'user-3'),
      });

      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
        details: { reason: 'NOT_OWNER' },
        status: 422,
      });
    });

    it('SHOULD refuse the same occurrence AND a counterpart of another family or unknown', async () => {
      await expect(
        failure(setup.execute({ ...swap, swapDueDate: '2026-12-25', swapTaskId: 'task-1' })),
      ).resolves.toMatchObject({ code: 'SWAP_COUNTERPART_INVALID' });

      found(
        {
          'task-1': dailyTaskFixture('task-1', 'user-1'),
          'task-2': dailyTaskFixture('task-2', 'user-2'),
        },
        { 'task-2': familyRoutineFixture({ ownerId: 'fam-other' }) },
      );
      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
        details: { reason: 'NOT_FAMILY' },
      });

      found({ 'task-1': dailyTaskFixture('task-1', 'user-1') });
      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
      });
    });

    it('SHOULD carry the FR 2 reason of the counterpart (marked, already requested, out of range, overdue)', async () => {
      tx.markState.mockImplementation(async (taskId: string) =>
        taskId === 'task-2' ? markFixture({ dueDate: '2026-12-26', taskId: 'task-2' }) : null,
      );
      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
        details: { reason: 'MARKED' },
      });

      tx.markState.mockResolvedValue(null);
      tx.openRequestsOn.mockImplementation(async (taskId: string) =>
        taskId === 'task-2' ? [swapRequestFixture({ taskId: 'task-2' })] : [],
      );
      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        details: { reason: 'ALREADY_REQUESTED' },
      });

      tx.openRequestsOn.mockResolvedValue([]);
      await expect(
        failure(setup.execute({ ...swap, swapDueDate: '2027-01-07' })),
      ).resolves.toMatchObject({ details: { reason: 'OUT_OF_RANGE' } });
    });

    it('SHOULD use the override owner of the counterpart date', async () => {
      tx.findOverride.mockImplementation(async (taskId: string) =>
        taskId === 'task-2'
          ? {
              changedAt: SWAP_NOW,
              changedById: null,
              dueDate: '2026-12-26',
              previousUserId: 'user-2',
              reason: null,
              requestId: null,
              source: 'DIRECT',
              taskId: 'task-2',
              userId: 'user-3',
            }
          : null,
      );

      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
        details: { reason: 'NOT_OWNER' },
      });
    });

    it('SHOULD refuse an archived counterpart task', async () => {
      found({
        'task-1': dailyTaskFixture('task-1', 'user-1'),
        'task-2': dailyTaskFixture('task-2', 'user-2', { archivedAt: new Date() }),
      });

      await expect(failure(setup.execute(swap))).resolves.toMatchObject({
        code: 'SWAP_COUNTERPART_INVALID',
      });
    });
  });

  it('SHOULD refuse a 201 character note with MESSAGE_TOO_LONG AND accept 200', async () => {
    await expect(
      failure(setup.execute({ ...base, message: 'a'.repeat(201), targetUserId: null })),
    ).resolves.toMatchObject({ code: 'MESSAGE_TOO_LONG', status: 422 });
    await expect(
      setup.execute({ ...base, message: 'a'.repeat(200), targetUserId: null }),
    ).resolves.toBeDefined();
  });

  it('SHOULD answer 404 for an unreadable task AND 422 on an archived family or task', async () => {
    marks.findTaskForMark.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    found(
      { 'task-1': dailyTaskFixture('task-1', 'user-1') },
      { 'task-1': familyRoutineFixture({ ownerId: 'fam-old' }) },
    );
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    found({ 'task-1': dailyTaskFixture('task-1', 'user-1') });
    await expect(
      failure(
        setup.execute({
          ...base,
          accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
          targetUserId: null,
        }),
      ),
    ).resolves.toMatchObject({ status: 422 });

    found({ 'task-1': dailyTaskFixture('task-1', 'user-1', { archivedAt: new Date() }) });
    await expect(failure(setup.execute({ ...base, targetUserId: null }))).resolves.toMatchObject({
      code: 'TASK_ARCHIVED',
    });
  });

  it('SHOULD refuse a date the task is not due on', async () => {
    found({
      'task-1': dailyTaskFixture('task-1', 'user-1', { endDate: '2026-12-24' }),
    });

    await expect(failure(setup.execute({ ...base, targetUserId: null }))).resolves.toMatchObject({
      code: 'MARK_DATE_NOT_DUE',
    });
  });

  it('SHOULD refuse a body that mixes a PASS with a counterpart or half a counterpart (400)', async () => {
    await expect(
      setup.execute({ ...base, swapTaskId: 'task-2', targetUserId: 'user-2' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      setup.execute({
        ...base,
        kind: RoutineSwapKind.SWAP,
        swapTaskId: 'task-2',
        targetUserId: 'user-2',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(swaps.withTasksLock).not.toHaveBeenCalled();
  });

  it('SHOULD answer ALREADY_REQUESTED when the partial unique index refuses a concurrent second request', async () => {
    tx.insertRequest.mockRejectedValue(
      new RoutineError(RoutineErrorCode.SWAP_NOT_ALLOWED, 'taken', { reason: 'ALREADY_REQUESTED' }),
    );

    await expect(failure(setup.execute({ ...base, targetUserId: null }))).resolves.toMatchObject({
      code: 'SWAP_NOT_ALLOWED',
      details: { reason: 'ALREADY_REQUESTED' },
      status: 422,
    });
  });
});
