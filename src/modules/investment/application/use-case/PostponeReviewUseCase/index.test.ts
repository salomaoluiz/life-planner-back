import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { agendaFixture, reviewOwners } from '@investment/domain/entity/mocks/review.fixture';
import { InvestmentAssetStatus } from '@investment/domain/enum';

import { reviewSpies, setup, spies, unit } from './index.mocks';

const asset = assetFixture({ id: 'asset-1', ownerId: 'user-1' });
const input = {
  accessibleOwners: reviewOwners,
  id: 'asset-1',
  now: new Date('2026-12-03T15:00:00Z'),
  today: '2026-12-03',
};

beforeEach(() => {
  spies.findAssetById.mockResolvedValue({ ...asset, operations: [], valuations: [] });
  reviewSpies.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
  unit.agenda.mockResolvedValue([
    agendaFixture({ assetId: 'asset-1', nextReviewOn: '2026-11-30' }),
    agendaFixture({ assetId: 'other', nextReviewOn: '2026-12-10' }),
  ]);
});

describe('PostponeReviewUseCase', () => {
  it('SHOULD move to the first free day on or after today + 7 AND keep the previous date for the undo', async () => {
    const result = await setup.execute(input);

    expect(result.nextReviewOn).toBe('2026-12-11');
    expect(result.undoUntil).toEqual(new Date('2026-12-03T15:10:00Z'));
    expect(unit.setDates).toHaveBeenCalledWith([
      {
        assetId: 'asset-1',
        nextReviewOn: '2026-12-11',
        postponedAt: input.now,
        postponedFromOn: '2026-11-30',
      },
    ]);
    expect(unit.insertReview).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 for reviews off or an archived asset AND 404 for an unknown asset', async () => {
    reviewSpies.findSettings.mockResolvedValueOnce(undefined);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });

    spies.findAssetById.mockResolvedValueOnce({
      ...asset,
      operations: [],
      status: InvestmentAssetStatus.ARCHIVED,
      valuations: [],
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });

    unit.agenda.mockResolvedValueOnce([]);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });

    spies.findAssetById.mockResolvedValueOnce(undefined);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
