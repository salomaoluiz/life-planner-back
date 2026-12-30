import {
  SWAP_ACCESS,
  SWAP_CLOCK,
  SWAP_NOW,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { RoutineSwapStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { locks, setup, swaps, tx } from './index.mocks';

const MEMBERS = ['user-1', 'user-2', 'user-3'];
const base = {
  accessibleOwners: SWAP_ACCESS,
  clock: SWAP_CLOCK,
  id: 'request-1',
  loadMemberIds: async () => MEMBERS,
  now: SWAP_NOW,
  userId: 'user-2',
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

describe('RefuseSwapRequestUseCase', () => {
  it('SHOULD refuse a personal request: REFUSED with the refuser as resolver', async () => {
    request();

    const result = await setup.execute(base);

    expect(locks).toEqual([['task-1']]);
    expect(tx.resolveRequest).toHaveBeenCalledWith('request-1', {
      resolution: null,
      resolvedAt: SWAP_NOW,
      resolvedById: 'user-2',
      status: RoutineSwapStatus.REFUSED,
    });
    expect(result).toMatchObject({ dismissedOnly: false, nobodyLeft: false });
    expect(result.item.status).toBe('REFUSED');
    expect(tx.addDismissal).not.toHaveBeenCalled();
  });

  it('SHOULD store a dismissal for an open request and keep it OPEN', async () => {
    request({ targetUserId: null });

    const result = await setup.execute(base);

    expect(tx.addDismissal).toHaveBeenCalledWith('request-1', 'user-2');
    expect(tx.resolveRequest).not.toHaveBeenCalled();
    expect(result).toMatchObject({ dismissedOnly: true, nobodyLeft: false });
    expect(result.item.status).toBe('OPEN');
  });

  it('SHOULD be idempotent for a second dismissal', async () => {
    request({ targetUserId: null });
    tx.dismissals.mockResolvedValue(['user-2']);

    await expect(setup.execute(base)).resolves.toMatchObject({ dismissedOnly: true });
    expect(tx.addDismissal).not.toHaveBeenCalled();
  });

  it('SHOULD set nobodyLeft after the last eligible member dismisses', async () => {
    request({ targetUserId: null });
    tx.dismissals.mockResolvedValue(['user-3']);

    await expect(setup.execute(base)).resolves.toMatchObject({ nobodyLeft: true });
  });

  it('SHOULD answer 404 to the requester, a non-target AND a stranger, 409 when not OPEN, 422 on an archived family', async () => {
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

    request();
    await expect(
      failure(
        setup.execute({
          ...base,
          accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        }),
      ),
    ).resolves.toMatchObject({ status: 422 });

    swaps.findRequest.mockResolvedValue(null);
    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });
  });

  it('SHOULD answer 404 when the request vanishes between the read and the lock', async () => {
    request();
    tx.findRequest.mockResolvedValue(null);

    await expect(failure(setup.execute(base))).resolves.toMatchObject({ status: 404 });
  });

  it('SHOULD default the clock to the current time when no now is given', async () => {
    const withoutNow = { ...base, now: undefined };

    request({ expiresAt: new Date('2999-01-01T00:00:00.000Z') });
    await expect(setup.execute(withoutNow)).resolves.toMatchObject({ dismissedOnly: false });
  });
});
