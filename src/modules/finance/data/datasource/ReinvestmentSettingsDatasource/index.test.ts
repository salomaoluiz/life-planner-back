import { mocks, setup, spies } from './index.mocks';

it('SHOULD read one settings row by owner AND answer null when absent', async () => {
  spies.findUnique.mockResolvedValue(mocks.row);

  await expect(setup.find('USER', 'user-1')).resolves.toEqual(mocks.row);
  expect(spies.findUnique).toHaveBeenCalledWith({
    where: { owner_owner_id: { owner: 'USER', owner_id: 'user-1' } },
  });

  spies.findUnique.mockResolvedValue(null);
  await expect(setup.find('USER', 'x')).resolves.toBeNull();
});

it('SHOULD read settings of many owners in one query AND skip the read without owners', async () => {
  spies.findMany.mockResolvedValue([mocks.row]);

  await expect(
    setup.findByOwners([
      { owner: 'USER', owner_id: 'user-1' },
      { owner: 'FAMILY', owner_id: 'family-1' },
    ]),
  ).resolves.toEqual([mocks.row]);
  expect(spies.findMany).toHaveBeenCalledWith({
    where: {
      OR: [
        { owner: 'USER', owner_id: 'user-1' },
        { owner: 'FAMILY', owner_id: 'family-1' },
      ],
    },
  });
  await expect(setup.findByOwners([])).resolves.toEqual([]);
  expect(spies.findMany).toHaveBeenCalledTimes(1);
});

it('SHOULD upsert the settings of the owner', async () => {
  spies.upsert.mockResolvedValue(mocks.row);

  await expect(
    setup.upsert({
      account_id: 'account-1',
      category_id: 'category-1',
      enabled: true,
      owner: 'USER',
      owner_id: 'user-1',
    }),
  ).resolves.toEqual(mocks.row);
  expect(spies.upsert).toHaveBeenCalledWith({
    create: {
      account_id: 'account-1',
      category_id: 'category-1',
      enabled: true,
      owner: 'USER',
      owner_id: 'user-1',
    },
    update: { account_id: 'account-1', category_id: 'category-1', enabled: true },
    where: { owner_owner_id: { owner: 'USER', owner_id: 'user-1' } },
  });
});

it('SHOULD delete the settings of one owner AND return the count', async () => {
  spies.deleteMany.mockResolvedValue({ count: 1 });

  await expect(setup.deleteByOwner('USER', 'user-1')).resolves.toBe(1);
  expect(spies.deleteMany).toHaveBeenCalledWith({
    where: { owner: 'USER', owner_id: 'user-1' },
  });
});
