import { agendaFixture, reviewOwners } from '@investment/domain/entity/mocks/review.fixture';

import { reviewSpies, setup } from './index.mocks';

describe('GetReviewsSummaryUseCase', () => {
  it('SHOULD sum the counts of the owners with reviews on AND list what is due', async () => {
    reviewSpies.findSettingsByOwners.mockResolvedValue(
      new Map([['user-1', { enabled: true, windowMonths: 6 }]]),
    );
    reviewSpies.findAgenda.mockResolvedValue([
      agendaFixture({ assetId: 'late', lastReviewedOn: '2026-06-05', nextReviewOn: '2026-11-30' }),
      agendaFixture({ assetId: 'soon', lastReviewedOn: '2026-09-05', nextReviewOn: '2026-12-20' }),
    ]);

    const result = await setup.execute({ accessibleOwners: reviewOwners, today: '2026-12-03' });

    expect(result).toMatchObject({
      counts: { overdue: 1, total: 2 },
      dueAssetIds: ['late'],
      enabled: true,
      longestAgo: { assetId: 'late', days: 181 },
    });
    expect(reviewSpies.findAgenda).toHaveBeenCalledWith([reviewOwners[0]]);
  });

  it('SHOULD be disabled when no owner has reviews on', async () => {
    reviewSpies.findSettingsByOwners.mockResolvedValue(new Map());
    reviewSpies.findAgenda.mockResolvedValue([]);

    const result = await setup.execute({
      accessibleOwners: reviewOwners,
      ownerId: 'user-1',
      today: '2026-12-03',
    });

    expect(result).toMatchObject({ enabled: false, longestAgo: null });
  });
});
