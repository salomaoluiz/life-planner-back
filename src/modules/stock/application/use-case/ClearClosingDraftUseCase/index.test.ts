import { purchase } from '@stock/application/mocks/stock.mocks';

import { base, mocks, now, setup } from './index.mocks';

it('SHOULD clear the draft WHEN nobody holds a valid lock', async () => {
  await setup.execute(base);
  expect(mocks.purchases.clearDraft).toHaveBeenCalledWith('purchase-id');
});

it('SHOULD clear the draft for the lock holder', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: new Date(now.getTime() - 1000), closingBy: 'user-id' }),
  );
  await setup.execute(base);
  expect(mocks.purchases.clearDraft).toHaveBeenCalledTimes(1);
});

it('SHOULD answer 409 WHEN another member holds a valid lock', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: new Date(now.getTime() - 1000), closingBy: 'other' }),
  );

  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'PURCHASE_CLOSING' },
  });
  expect(mocks.purchases.clearDraft).not.toHaveBeenCalled();
});
