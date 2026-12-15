import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';

import { settlementSpies, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD answer the settlement and the trip of a locked row', async () => {
    settlementSpies.findByTransaction.mockResolvedValue(settlementFixture());

    await expect(setup.execute({ transactionId: 'row-1' })).resolves.toEqual({
      settlementId: 'settlement-1',
      tripId: 'trip-1',
    });
  });

  it('SHOULD answer null when no settlement owns the row', async () => {
    settlementSpies.findByTransaction.mockResolvedValue(null);

    await expect(setup.execute({ transactionId: 'row-1' })).resolves.toBeNull();
  });
});
