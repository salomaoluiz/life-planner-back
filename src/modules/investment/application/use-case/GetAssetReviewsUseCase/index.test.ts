import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import {
  agendaFixture,
  reviewFixture,
  reviewOwners,
} from '@investment/domain/entity/mocks/review.fixture';

import { reviewSpies, setup, spies } from './index.mocks';

const asset = assetFixture({ id: 'asset-1', ownerId: 'user-1' });
const base = { accessibleOwners: reviewOwners, id: 'asset-1' };

beforeEach(() => {
  spies.findAssetById.mockResolvedValue({ ...asset, operations: [], valuations: [] });
  reviewSpies.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
  reviewSpies.findAgenda.mockResolvedValue([agendaFixture({ assetId: 'asset-1' })]);
});

describe('GetAssetReviewsUseCase', () => {
  it('SHOULD return 20 reviews and a cursor to the next page, with the next date on the first page', async () => {
    reviewSpies.findReviews.mockResolvedValue(
      Array.from({ length: 21 }, (_, index) => reviewFixture({ id: `r${index}` })),
    );

    const page = await setup.execute(base);

    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).not.toBeNull();
    expect(page.nextReviewOn).toBe('2026-12-10');
    expect(page.enabled).toBe(true);
    expect(reviewSpies.findReviews).toHaveBeenCalledWith('asset-1', undefined, 21);
  });

  it('SHOULD read the next page from the cursor AND end with a null cursor', async () => {
    reviewSpies.findReviews.mockResolvedValue([reviewFixture()]);
    const cursor = Buffer.from('2026-06-01|review-1').toString('base64url');

    const page = await setup.execute({ ...base, cursor });

    expect(reviewSpies.findReviews).toHaveBeenCalledWith(
      'asset-1',
      { id: 'review-1', reviewedOn: '2026-06-01' },
      21,
    );
    expect(page.nextCursor).toBeNull();
    expect(reviewSpies.findAgenda).not.toHaveBeenCalled();
  });

  it('SHOULD ignore a broken cursor AND answer 404 for an asset the caller cannot reach', async () => {
    reviewSpies.findReviews.mockResolvedValue([]);
    await setup.execute({ ...base, cursor: 'garbage' });
    expect(reviewSpies.findReviews).toHaveBeenCalledWith('asset-1', undefined, 21);

    spies.findAssetById.mockResolvedValue({
      ...asset,
      operations: [],
      ownerId: 'x',
      valuations: [],
    });
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
  });
});
