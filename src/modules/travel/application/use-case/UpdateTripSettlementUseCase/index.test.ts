import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';

import { settlementSpies, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD persist the merged settlement', async () => {
    const { createdBy, id, tripId, ...input } = settlementFixture({ note: 'pix' });

    settlementSpies.update.mockResolvedValue(settlementFixture({ note: 'pix' }));

    const result = await setup.execute({ id, input, userId: 'user-1' });

    expect(result.note).toBe('pix');
    expect(settlementSpies.update).toHaveBeenCalledWith(id, input, 'user-1');
    expect([createdBy, tripId]).toEqual(['user-1', 'trip-1']);
  });
});
