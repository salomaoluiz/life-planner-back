import { purchase } from '@stock/application/mocks/stock.mocks';
import { PurchaseStatuses } from '@stock/domain/entity/PurchaseEntity';

import { base, mocks, now, setup } from './index.mocks';

it('SHOULD save the draft for the holder of a valid lock', async () => {
  await expect(setup.execute(base)).resolves.toEqual({ updatedAt: now });
  expect(mocks.purchases.saveDraft).toHaveBeenCalledWith('purchase-id', 'user-id', base.draft, now);
});

it('SHOULD answer CLOSING_LOCK_REQUIRED WHEN there is no valid lock', async () => {
  mocks.purchases.findById.mockResolvedValue(purchase('purchase-id'));
  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'CLOSING_LOCK_REQUIRED' },
  });

  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', {
      closingAt: new Date(now.getTime() - 4 * 60_000),
      closingBy: 'user-id',
    }),
  );
  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'CLOSING_LOCK_REQUIRED' },
  });
});

it('SHOULD answer PURCHASE_CLOSING WHEN another member holds the lock', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', {
      closingAt: new Date(now.getTime() - 60_000),
      closingBy: 'other',
      closingByName: 'Ana',
    }),
  );

  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { by: { id: 'other', name: 'Ana' }, code: 'PURCHASE_CLOSING' },
  });
  expect(mocks.purchases.saveDraft).not.toHaveBeenCalled();
});

it('SHOULD refuse a purchase that is not open AND a draft over 64 KB', async () => {
  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { status: PurchaseStatuses.CLOSED }),
  );
  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'PURCHASE_NOT_OPEN' },
  });

  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', { closingAt: new Date(now.getTime() - 1000), closingBy: 'user-id' }),
  );
  await expect(
    setup.execute({
      ...base,
      draft: { ...base.draft, notes: 'x'.repeat(70 * 1024) },
    }),
  ).rejects.toMatchObject({ response: { code: 'CLOSING_DRAFT_TOO_LARGE' } });
});

it('SHOULD refuse WHEN the family is archived', async () => {
  const { archivedOwners } = await import('@stock/application/mocks/stock.mocks');

  mocks.purchases.findById.mockResolvedValue(
    purchase('purchase-id', {
      closingAt: new Date(now.getTime() - 1000),
      closingBy: 'user-id',
      owner: 'FAMILY' as never,
      ownerId: 'family-id',
    }),
  );
  await expect(setup.execute({ ...base, accessibleOwners: archivedOwners })).rejects.toThrow();
});
