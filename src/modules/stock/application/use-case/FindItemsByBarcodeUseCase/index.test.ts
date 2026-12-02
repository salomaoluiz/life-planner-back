import { BadRequestException } from '@nestjs/common';

import { item, lot } from '@stock/application/mocks/stock.mocks';

import { mocks, setup } from './index.mocks';

it('SHOULD search the normalized code in every accessible owner in one call', async () => {
  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    code: '036000291452',
  });

  expect(mocks.stock.findByBarcode).toHaveBeenCalledTimes(1);
  expect(mocks.stock.findByBarcode).toHaveBeenCalledWith(
    mocks.accessibleOwners.map(({ owner, ownerId }) => ({ owner, ownerId })),
    '0036000291452',
  );
  expect(result).toEqual({ code: '0036000291452', matches: [] });
  expect(mocks.catalog.findCatalogByOwners).not.toHaveBeenCalled();
});

it('SHOULD return a view per match WITH the brand that owns the code', async () => {
  mocks.stock.findByBarcode.mockResolvedValue([{ brandId: 'b1', item: item([lot('l1', 3)]) }]);

  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    code: '7891000100103',
  });

  expect(result.matches).toHaveLength(1);
  expect(result.matches[0].brandId).toBe('b1');
  expect(result.matches[0].view.quantity).toBe(3);
});

it('SHOULD answer 400 for a wrong check digit WITHOUT querying', async () => {
  await expect(
    setup.execute({ accessibleOwners: mocks.accessibleOwners, code: '7891000100104' }),
  ).rejects.toThrow(BadRequestException);
  expect(mocks.stock.findByBarcode).not.toHaveBeenCalled();
});
