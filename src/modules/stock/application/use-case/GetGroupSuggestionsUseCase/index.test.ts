import { ForbiddenException } from '@nestjs/common';

import { mocks, setup } from './index.mocks';

function candidate(id: string, name: string, extra = {}) {
  return {
    id,
    name,
    owner: 'USER',
    ownerId: 'user-id',
    quantity: 1,
    unit: 'liter',
    ...extra,
  };
}

it('SHOULD group the linked items AND propose the name and the max min/ideal', async () => {
  mocks.brands.findGroupCandidates.mockResolvedValue({
    items: [
      candidate('1', 'Leite integral Italac', { idealQuantity: 4, minQuantity: 2 }),
      candidate('2', 'Leite Piracanjuba', { idealQuantity: 3, minQuantity: 2 }),
      candidate('3', 'Arroz'),
    ],
    pairs: [['1', '2']],
  });

  const groups = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    ownerId: 'user-id',
  });

  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({
    idealQuantity: 4,
    key: 'a'.repeat(32),
    minQuantity: 2,
    suggestedName: 'Leite',
    sumMinQuantity: 4,
  });
  expect(mocks.brands.groupKey).toHaveBeenCalledWith(['1', '2']);
});

it('SHOULD skip a dismissed group AND answer nothing without candidates', async () => {
  mocks.brands.findGroupCandidates.mockResolvedValue({
    items: [candidate('1', 'Leite A'), candidate('2', 'Leite B')],
    pairs: [['2', '1']],
  });
  mocks.brands.findDismissedKeys.mockResolvedValue(['a'.repeat(32)]);

  expect(
    await setup.execute({ accessibleOwners: mocks.accessibleOwners, ownerId: 'user-id' }),
  ).toEqual([]);

  mocks.brands.findGroupCandidates.mockResolvedValue({ items: [], pairs: [] });
  expect(
    await setup.execute({ accessibleOwners: mocks.accessibleOwners, ownerId: 'user-id' }),
  ).toEqual([]);
  expect(mocks.brands.findDismissedKeys).toHaveBeenCalledTimes(1);
});

it('SHOULD answer 403 for an owner the user cannot read', async () => {
  await expect(
    setup.execute({ accessibleOwners: mocks.accessibleOwners, ownerId: 'stranger' }),
  ).rejects.toThrow(ForbiddenException);
});
