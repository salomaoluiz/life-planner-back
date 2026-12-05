import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

describe('createCategory', () => {
  it('SHOULD translate to snake_case columns (no parent_id for a root) AND map the result', async () => {
    const result = await setup.createCategory({
      depthLevel: 0,
      icon: 'cart',
      iconColor: '#000000',
      name: 'Groceries',
      owner: OwnerType.USER,
      ownerId: 'owner-id',
      type: TransactionType.EXPENSE,
    });

    expect(mocks.categoryDatasource.create).toHaveBeenCalledWith({
      all_scopes: undefined,
      creator_id: undefined,
      depth_level: 0,
      icon: 'cart',
      icon_color: '#000000',
      name: 'Groceries',
      owner: 'USER',
      owner_id: 'owner-id',
      parent_id: undefined,
      scopes: undefined,
      type: 'EXPENSE',
    });
    expect(result).toBe(mocks.categoryEntity);
  });

  it('SHOULD pass the ALL flag, the creator and the snake_case scopes', async () => {
    await setup.createCategory({
      allScopes: true,
      creatorId: 'creator',
      depthLevel: 0,
      icon: 'cart',
      iconColor: '#000000',
      name: 'Groceries',
      owner: OwnerType.USER,
      ownerId: 'creator',
      scopes: [
        { owner: OwnerType.USER, ownerId: 'creator' },
        { owner: OwnerType.FAMILY, ownerId: 'family' },
      ],
      type: TransactionType.EXPENSE,
    });

    expect(mocks.categoryDatasource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        all_scopes: true,
        creator_id: 'creator',
        scopes: [
          { owner: 'USER', owner_id: 'creator' },
          { owner: 'FAMILY', owner_id: 'family' },
        ],
      }),
    );
  });
});

describe('scope methods', () => {
  it('SHOULD translate addScope, removeScope and detachFamilyScope to the datasource', async () => {
    const family = { owner: OwnerType.FAMILY, ownerId: 'family' };

    await setup.addScope({ creatorId: 'creator', owner: family });
    await setup.removeScope(family);

    expect(mocks.categoryDatasource.addScope).toHaveBeenCalledWith({
      creator_id: 'creator',
      owner: 'FAMILY',
      owner_id: 'family',
    });
    expect(mocks.categoryDatasource.removeScope).toHaveBeenCalledWith({
      owner: 'FAMILY',
      owner_id: 'family',
    });
    expect(await setup.detachFamilyScope({ creatorId: 'creator', familyId: 'family' })).toBe(2);
    expect(mocks.categoryDatasource.detachFamilyScope).toHaveBeenCalledWith({
      creator_id: 'creator',
      family_id: 'family',
    });
  });
});

describe('deleteCategory / existsByOwner', () => {
  it('SHOULD delegate to the datasource', async () => {
    await setup.deleteCategory('id-1');
    const exists = await setup.existsByOwner({ owner: OwnerType.FAMILY, ownerId: 'fam' });

    expect(mocks.categoryDatasource.delete).toHaveBeenCalledWith('id-1');
    expect(mocks.categoryDatasource.exists).toHaveBeenCalledWith({
      owner: 'FAMILY',
      owner_id: 'fam',
    });
    expect(exists).toBe(true);
  });
});

describe('findCategories', () => {
  it('SHOULD forward owners and type AND map every row', async () => {
    const owners = [{ owner: OwnerType.USER, ownerId: 'u' }];

    const result = await setup.findCategories({ owners, type: TransactionType.INCOME });

    expect(mocks.categoryDatasource.findByOwners).toHaveBeenCalledWith({ owners, type: 'INCOME' });
    expect(result).toEqual([mocks.categoryEntity]);
  });
});

describe('findCategoriesByIds', () => {
  it('SHOULD read the rows by id AND read nothing for no ids', async () => {
    mocks.categoryDatasource.findByIds.mockClear();

    expect(await setup.findCategoriesByIds([])).toEqual([]);
    expect(mocks.categoryDatasource.findByIds).not.toHaveBeenCalled();

    expect(await setup.findCategoriesByIds(['cat-1'])).toEqual([mocks.categoryEntity]);
    expect(mocks.categoryDatasource.findByIds).toHaveBeenCalledWith(['cat-1']);
  });
});

describe('findSystemCategoryIds', () => {
  it('SHOULD return only the owner-less rows AND read nothing for no ids', async () => {
    mocks.categoryDatasource.findByIds.mockClear();

    expect(await setup.findSystemCategoryIds([])).toEqual([]);
    expect(mocks.categoryDatasource.findByIds).not.toHaveBeenCalled();

    mocks.categoryDatasource.findByIds.mockResolvedValueOnce([
      { id: 'system-1', owner: null },
      { id: 'cat-1', owner: 'USER' },
    ]);

    expect(await setup.findSystemCategoryIds(['system-1', 'cat-1'])).toEqual(['system-1']);
  });
});

describe('findCategoryById', () => {
  it('SHOULD map the row, or return undefined WHEN not found', async () => {
    expect(await setup.findCategoryById('id-1')).toBe(mocks.categoryEntity);

    mocks.categoryDatasource.findById.mockResolvedValueOnce(null);
    spies.mapper.toDomain.mockClear();

    expect(await setup.findCategoryById('id-1')).toBeUndefined();
    expect(spies.mapper.toDomain).not.toHaveBeenCalled();
  });
});

describe('updateCategory', () => {
  it('SHOULD translate to columns, keep null (root) distinct from undefined AND map subtree depths', async () => {
    const result = await setup.updateCategory({
      depthLevel: 0,
      id: 'id-1',
      parentId: null,
      subtreeDepths: [{ depthLevel: 1, id: 'child' }],
    });

    expect(mocks.categoryDatasource.update).toHaveBeenCalledWith({
      depth_level: 0,
      icon: undefined,
      icon_color: undefined,
      id: 'id-1',
      name: undefined,
      parent_id: null,
      subtree_depths: [{ depth_level: 1, id: 'child' }],
      type: undefined,
    });
    expect(result).toBe(mocks.categoryEntity);
  });
});

it('SHOULD map the subtree appearance to datasource rows WHEN updating', async () => {
  await setup.updateCategory({
    id: 'parent',
    subtreeAppearance: [{ icon: 'folder', iconColor: '#112233', id: 'child' }],
  });

  expect(mocks.categoryDatasource.update).toHaveBeenCalledWith(
    expect.objectContaining({
      subtree_appearance: [{ icon: 'folder', icon_color: '#112233', id: 'child' }],
    }),
  );
});
