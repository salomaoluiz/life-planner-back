import {
  SWAP_ACCESS,
  SWAP_CLOCK,
  SWAP_NOW,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { RoutineSwapKind, RoutineSwapStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { locks, setup, swaps, tx } from './index.mocks';

const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  id: 'request-1',
  loadMemberIds: async () => ['user-1', 'user-2'],
  now: SWAP_NOW,
  userId: 'user-1',
};

function request(overrides = {}) {
  const value = swapRequestFixture(overrides);

  swaps.findRequest.mockResolvedValue(value);
  tx.findRequest.mockResolvedValue(value);

  return value;
}

beforeEach(() => {
  tx.resolveRequest.mockImplementation(async (id: string, patch: object) =>
    swapRequestFixture({ id, ...patch }),
  );
});

describe('CancelSwapRequestUseCase', () => {
  it('SHOULD cancel an OPEN request as BY_REQUESTER under the lock of both tasks', async () => {
    request({ kind: RoutineSwapKind.SWAP, swapDueDate: '2026-12-26', swapTaskId: 'task-2' });

    const item = await setup.execute(base);

    expect(locks).toEqual([['task-1', 'task-2']]);
    expect(tx.resolveRequest).toHaveBeenCalledWith('request-1', {
      resolution: 'BY_REQUESTER',
      resolvedAt: SWAP_NOW,
      resolvedById: 'user-1',
      status: RoutineSwapStatus.CANCELLED,
    });
    expect(item.status).toBe('CANCELLED');
  });

  it('SHOULD answer 409 NOT_OPEN after acceptance (going back is a direct change) AND for an expired request', async () => {
    request({ status: RoutineSwapStatus.ACCEPTED });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      code: 'SWAP_REQUEST_NOT_OPEN',
      details: { status: 'ACCEPTED' },
      status: 409,
    });

    request({ expiresAt: SWAP_NOW });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({
      details: { status: 'EXPIRED' },
    });
  });

  it('SHOULD answer 404 to a non-requester, a missing request AND another family, 422 on an archived family', async () => {
    request();
    await expect(failure(setup.execute({ ...base, userId: 'user-2' }))).resolves.toMatchObject({
      status: 404,
    });

    swaps.findRequest.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

    request({ familyId: 'fam-other' });
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });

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

  it('SHOULD answer 404 when the request vanishes between the read and the lock', async () => {
    request();
    tx.findRequest.mockResolvedValue(null);

    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });
  });

  it('SHOULD default the clock to the current time AND lock only the main task of a PASS', async () => {
    const withoutNow = { ...base, now: undefined };

    request({ expiresAt: new Date('2999-01-01T00:00:00.000Z') });
    await expect(setup.execute(withoutNow)).resolves.toMatchObject({ status: 'CANCELLED' });
    expect(locks).toEqual([['task-1']]);
  });
});
