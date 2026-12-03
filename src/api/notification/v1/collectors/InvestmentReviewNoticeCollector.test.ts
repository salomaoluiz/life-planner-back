import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { InvestmentReviewNoticeCollector } from './InvestmentReviewNoticeCollector';

const due = { execute: jest.fn() };
const setup = new InvestmentReviewNoticeCollector(due as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => jest.clearAllMocks());

describe('InvestmentReviewNoticeCollector', () => {
  it('SHOULD make one item per due asset, overdue or due today, named by its ticker', async () => {
    due.execute.mockResolvedValue([
      {
        assetId: 'a1',
        name: 'Itausa',
        nextReviewOn: '2026-12-03',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        ticker: 'ITSA4',
      },
      {
        assetId: 'a2',
        name: 'Tesouro IPCA+ 2035',
        nextReviewOn: '2026-11-30',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        ticker: null,
      },
    ]);

    const items = await setup.collect({ localDate: '2026-12-03', ownerNames: {}, owners });

    expect(due.execute).toHaveBeenCalledWith({ accessibleOwners: owners, localDate: '2026-12-03' });
    expect(items).toEqual([
      expect.objectContaining({
        dueDate: '2026-12-03',
        module: 'INVESTMENT',
        route: '/investments/reviews',
        snapshot: { description: 'ITSA4', ownerName: undefined },
        sourceId: 'a1',
        state: 'DUE_TODAY',
        type: 'INVESTMENT_REVIEW_DUE',
      }),
      expect.objectContaining({
        snapshot: { description: 'Tesouro IPCA+ 2035', ownerName: undefined },
        state: 'OVERDUE',
      }),
    ]);
  });

  it('SHOULD read nothing for no owners', async () => {
    expect(await setup.collect({ localDate: '2026-12-03', ownerNames: {}, owners: [] })).toEqual(
      [],
    );
    expect(due.execute).not.toHaveBeenCalled();
  });
});
