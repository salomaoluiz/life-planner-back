import { SWAP_NOW, swapRequestFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { RoutineSwapStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { failure } from '../swapHarness.mocks';
import { setup, swaps } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = {
  accessibleOwners,
  loadMemberIds: jest.fn().mockResolvedValue(['user-1', 'user-2', 'user-3']),
  now: SWAP_NOW,
  userId: 'user-2',
};
function later(hours: number) {
  return new Date(SWAP_NOW.getTime() + hours * 3_600_000);
}

describe('GetSwapRequestsUseCase', () => {
  beforeEach(() => {
    base.loadMemberIds.mockClear();
  });

  it('SHOULD expire the due requests first, then read ONCE for the readable families', async () => {
    await setup.execute(base);

    expect(swaps.expireDueForFamilies).toHaveBeenCalledWith(['fam-1', 'fam-old'], SWAP_NOW);
    expect(swaps.findRequestsForFamilies).toHaveBeenCalledWith({
      familyIds: ['fam-1', 'fam-old'],
      since: new Date('2026-12-22T13:00:00.000Z'),
      userId: 'user-2',
    });
    expect(swaps.expireDueForFamilies.mock.invocationCallOrder[0]).toBeLessThan(
      swaps.findRequestsForFamilies.mock.invocationCallOrder[0],
    );
  });

  it('SHOULD list as incoming the OPEN not expired requests for the target or open to the family, ordered by expiry, outside archived families', async () => {
    swaps.findRequestsForFamilies.mockResolvedValue({
      dismissed: new Map([['r-dismissed', ['user-2']]]),
      requests: [
        swapRequestFixture({ expiresAt: later(5), id: 'r-late', targetUserId: 'user-2' }),
        swapRequestFixture({ expiresAt: later(2), id: 'r-open', targetUserId: null }),
        swapRequestFixture({ expiresAt: later(3), id: 'r-dismissed', targetUserId: null }),
        swapRequestFixture({
          expiresAt: later(1),
          familyId: 'fam-old',
          id: 'r-old',
          targetUserId: 'user-2',
        }),
        swapRequestFixture({ expiresAt: later(4), id: 'r-other', targetUserId: 'user-3' }),
        swapRequestFixture({ expiresAt: later(-1), id: 'r-expired', targetUserId: 'user-2' }),
        swapRequestFixture({
          id: 'r-refused',
          status: RoutineSwapStatus.REFUSED,
          targetUserId: 'user-2',
        }),
        swapRequestFixture({ id: 'r-mine', requesterId: 'user-2', targetUserId: 'user-3' }),
      ],
    });

    const result = await setup.execute(base);

    expect(result.incoming.map((request) => request.id)).toEqual(['r-open', 'r-late']);
  });

  it('SHOULD list as outgoing the viewer OPEN requests plus REFUSED and ACCEPTED of the last 24 hours', async () => {
    const mine = { requesterId: 'user-2', targetUserId: 'user-3' };

    swaps.findRequestsForFamilies.mockResolvedValue({
      dismissed: new Map(),
      requests: [
        swapRequestFixture({ ...mine, expiresAt: later(2), id: 'open' }),
        swapRequestFixture({
          ...mine,
          id: 'refused',
          resolvedAt: later(-3),
          status: RoutineSwapStatus.REFUSED,
        }),
        swapRequestFixture({
          ...mine,
          id: 'accepted',
          resolvedAt: later(-23),
          status: RoutineSwapStatus.ACCEPTED,
        }),
        swapRequestFixture({
          ...mine,
          id: 'old',
          resolvedAt: later(-25),
          status: RoutineSwapStatus.ACCEPTED,
        }),
        swapRequestFixture({
          ...mine,
          id: 'cancelled',
          resolvedAt: later(-1),
          status: RoutineSwapStatus.CANCELLED,
        }),
        swapRequestFixture({ ...mine, expiresAt: later(-1), id: 'expired' }),
        swapRequestFixture({ id: 'not-mine', requesterId: 'user-1' }),
      ],
    });

    const result = await setup.execute(base);

    expect(result.outgoing.map((request) => request.id).sort()).toEqual([
      'accepted',
      'open',
      'refused',
    ]);
  });

  it('SHOULD flag nobodyLeft for an open-to-family request every eligible member dismissed, loading the members only then', async () => {
    swaps.findRequestsForFamilies.mockResolvedValue({
      dismissed: new Map([['open', ['user-1', 'user-3']]]),
      requests: [
        swapRequestFixture({
          expiresAt: later(2),
          id: 'open',
          requesterId: 'user-2',
          targetUserId: null,
        }),
      ],
    });

    const result = await setup.execute(base);

    expect([...result.nobodyLeft]).toEqual(['open']);
    expect(base.loadMemberIds).toHaveBeenCalledTimes(1);

    swaps.findRequestsForFamilies.mockResolvedValue({ dismissed: new Map(), requests: [] });
    await setup.execute(base);

    expect(base.loadMemberIds).toHaveBeenCalledTimes(1);
  });

  it('SHOULD narrow to one family AND answer 403 for an unreadable one', async () => {
    await setup.execute({ ...base, familyId: 'fam-1' });

    expect(swaps.findRequestsForFamilies).toHaveBeenCalledWith(
      expect.objectContaining({ familyIds: ['fam-1'] }),
    );
    await expect(failure(setup.execute({ ...base, familyId: 'stranger' }))).resolves.toMatchObject({
      status: 403,
    });
  });
});
