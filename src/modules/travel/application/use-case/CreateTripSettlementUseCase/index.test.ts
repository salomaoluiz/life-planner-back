import { UnprocessableEntityException } from '@nestjs/common';

import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';
import { MAX_SETTLEMENTS } from '@travel/domain/enum';

import { settlementSpies, setup } from './index.mocks';

const { createdBy, id, tripId, ...input } = settlementFixture();

describe('execute', () => {
  it('SHOULD persist the settlement under the limit', async () => {
    settlementSpies.count.mockResolvedValue(3);
    settlementSpies.create.mockResolvedValue(settlementFixture());

    const result = await setup.execute({ input, tripId: 'trip-1', userId: 'user-1' });

    expect(result.id).toBe(id);
    expect(settlementSpies.create).toHaveBeenCalledWith('trip-1', input, 'user-1');
    expect(createdBy).toBe('user-1');
    expect(tripId).toBe('trip-1');
  });

  it('SHOULD refuse the 501st settlement', async () => {
    settlementSpies.count.mockResolvedValue(MAX_SETTLEMENTS);

    await expect(
      setup.execute({ input, tripId: 'trip-1', userId: 'user-1' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(settlementSpies.create).not.toHaveBeenCalled();
  });
});
