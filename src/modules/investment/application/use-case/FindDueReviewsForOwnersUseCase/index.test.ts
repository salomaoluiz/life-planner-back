import { reviewOwners } from '@investment/domain/entity/mocks/review.fixture';

import { reviewSpies, setup } from './index.mocks';

describe('FindDueReviewsForOwnersUseCase', () => {
  it('SHOULD look for due assets only in the owners with reviews on', async () => {
    reviewSpies.findSettingsByOwners.mockResolvedValue(
      new Map([
        ['fam', { enabled: false, windowMonths: 6 }],
        ['user-1', { enabled: true, windowMonths: 6 }],
      ]),
    );
    reviewSpies.findDue.mockResolvedValue([{ assetId: 'a' }]);

    const result = await setup.execute({
      accessibleOwners: reviewOwners,
      localDate: '2026-12-03',
    });

    expect(result).toEqual([{ assetId: 'a' }]);
    expect(reviewSpies.findDue).toHaveBeenCalledWith([reviewOwners[0]], '2026-12-03');
  });
});
