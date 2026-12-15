import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';
import { TripSettlementFinanceMode } from '@travel/domain/enum';

import { owners, settlementSpies, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD split the rows into the ones to delete AND the ones to release', async () => {
    settlementSpies.findAll.mockResolvedValue([
      settlementFixture({ financeMode: TripSettlementFinanceMode.CREATE, transactionId: 'row-1' }),
      settlementFixture({
        financeMode: TripSettlementFinanceMode.LINK,
        linkedPreviousCategoryId: 'cat-1',
        transactionId: 'row-2',
      }),
      settlementFixture({ financeMode: TripSettlementFinanceMode.NONE }),
    ]);

    await expect(setup.execute({ accessibleOwners: owners, tripId: 'trip-1' })).resolves.toEqual({
      created: ['row-1'],
      linked: [{ previousCategoryId: 'cat-1', transactionId: 'row-2' }],
    });
  });
});
