import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };

it('SHOULD read the settings of one owner AND map them, or undefined when absent', async () => {
  await expect(setup.findSettings(personal)).resolves.toBe(mocks.entity);
  expect(mocks.datasource.find).toHaveBeenCalledWith('USER', 'user-1');

  mocks.datasource.find.mockResolvedValueOnce(null);
  await expect(setup.findSettings(personal)).resolves.toBeUndefined();
});

it('SHOULD read the settings of many owners in snake_case', async () => {
  await expect(setup.findSettingsByOwners([personal, family])).resolves.toEqual([mocks.entity]);
  expect(mocks.datasource.findByOwners).toHaveBeenCalledWith([
    { owner: 'USER', owner_id: 'user-1' },
    { owner: 'FAMILY', owner_id: 'family-1' },
  ]);
});

it('SHOULD upsert the settings translating the params', async () => {
  await expect(
    setup.upsertSettings({
      accountId: 'account-1',
      categoryId: 'category-1',
      enabled: true,
      owner: OwnerType.USER,
      ownerId: 'user-1',
    }),
  ).resolves.toBe(mocks.entity);
  expect(mocks.datasource.upsert).toHaveBeenCalledWith({
    account_id: 'account-1',
    category_id: 'category-1',
    enabled: true,
    owner: 'USER',
    owner_id: 'user-1',
  });
});

it('SHOULD delete the settings of one owner', async () => {
  await expect(setup.deleteSettingsByOwner(personal)).resolves.toBe(1);
  expect(mocks.datasource.deleteByOwner).toHaveBeenCalledWith('USER', 'user-1');
});
