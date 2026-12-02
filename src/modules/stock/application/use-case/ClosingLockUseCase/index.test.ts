import { ConflictException } from '@nestjs/common';

import { purchase } from '@stock/application/mocks/stock.mocks';
import { PurchaseStatuses } from '@stock/domain/entity/PurchaseEntity';

import { base, mocks, setup } from './index.mocks';

const now = new Date('2026-11-18T12:00:00.000Z');

it('SHOULD take the lock AND renew it for the same closer', async () => {
  const result = await setup.execute({ ...base, now });

  expect(result).toEqual({
    closingAt: now,
    closingBy: { id: 'user-id', name: '' },
    expiresAt: new Date(now.getTime() + 3 * 60_000),
  });

  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: new Date(now.getTime() - 60_000), closingBy: 'user-id' }),
  );
  await setup.execute({ ...base, now });
  expect(mocks.purchases.setClosing).toHaveBeenCalledTimes(2);
});

it('SHOULD answer 409 with the closer WHEN another member holds a valid lock', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', {
      closingAt: new Date(now.getTime() - 60_000),
      closingBy: 'other',
      closingByName: 'Ana',
    }),
  );

  await expect(setup.execute({ ...base, now })).rejects.toMatchObject({
    response: { by: { id: 'other', name: 'Ana' }, code: 'PURCHASE_CLOSING' },
  });
});

it('SHOULD take over an expired lock (3 minutes)', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', {
      closingAt: new Date(now.getTime() - 4 * 60_000),
      closingBy: 'other',
    }),
  );

  await expect(setup.execute({ ...base, now })).resolves.toMatchObject({
    closingBy: { id: 'user-id' },
  });
});

it('SHOULD take over a valid lock of another member only with takeOver AND pass the device', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: new Date(now.getTime() - 60_000), closingBy: 'other' }),
  );

  const result = await setup.execute({
    ...base,
    deviceId: '0d6f6f0e-6a62-4d77-8d8e-3d6f0b1a1c11',
    now,
    takeOver: true,
  });

  expect(result.closingBy?.id).toBe('user-id');
  expect(mocks.purchases.setClosing).toHaveBeenCalledWith(
    'purchase-id',
    'user-id',
    now,
    '0d6f6f0e-6a62-4d77-8d8e-3d6f0b1a1c11',
  );
});

it('SHOULD release only the own lock', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: now, closingBy: 'user-id' }),
  );
  await setup.execute({ ...base, now, release: true });
  expect(mocks.purchases.setClosing).toHaveBeenCalledWith('purchase-id', null, now, undefined);

  mocks.purchases.setClosing.mockClear();
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: now, closingBy: 'other' }),
  );
  await setup.execute({ ...base, now, release: true });
  expect(mocks.purchases.setClosing).not.toHaveBeenCalled();
});

it('SHOULD refuse (409) a purchase that is not open or ended', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { status: PurchaseStatuses.CLOSED }),
  );

  await expect(setup.execute({ ...base, now })).rejects.toThrow(ConflictException);
});
