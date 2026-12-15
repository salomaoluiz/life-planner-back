import { TripShareTargetKind } from '@travel/domain/enum';

import { owners, setup, splitSpies, viewTargetFixture } from './index.mocks';

const base = {
  accessibleOwners: owners,
  blocked: [],
  missingRate: [],
  targets: [viewTargetFixture()],
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('execute', () => {
  it('SHOULD send the target back to without split', async () => {
    const target = { id: 'tx-1', kind: TripShareTargetKind.TRANSACTION };

    await setup.execute({ ...base, target });

    expect(splitSpies.writeShares).toHaveBeenCalledWith(
      'trip-1',
      { deletes: [target], upserts: [] },
      'user-1',
    );
  });

  it('SHOULD refuse a guest expense', async () => {
    await expect(
      setup.execute({ ...base, target: { id: 'ge', kind: TripShareTargetKind.GUEST_EXPENSE } }),
    ).rejects.toMatchObject({ response: { code: 'SHARE_TARGET_NOT_ALLOWED' } });
  });
});
