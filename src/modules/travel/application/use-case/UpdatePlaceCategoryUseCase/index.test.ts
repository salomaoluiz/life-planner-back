import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { categoryFixture, categorySpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'cat-1' };

describe('UpdatePlaceCategoryUseCase', () => {
  beforeEach(() => {
    categorySpies.findById.mockResolvedValue(categoryFixture());
    categorySpies.findByNameKey.mockResolvedValue(null);
    categorySpies.update.mockResolvedValue(categoryFixture());
  });

  it('SHOULD apply only the fields sent AND recompute the key on a rename', async () => {
    await setup.execute({ ...base, color: '#000000', name: ' Café  Bars ' });

    expect(categorySpies.update).toHaveBeenCalledWith('cat-1', {
      color: '#000000',
      name: 'Café Bars',
      nameKey: 'cafe bars',
    });
  });

  it('SHOULD refuse a rename to the name of another active category (409) but not to its own', async () => {
    categorySpies.findByNameKey.mockResolvedValue(categoryFixture({ id: 'other' }));
    await expect(setup.execute({ ...base, name: 'Taken' })).rejects.toBeInstanceOf(
      ConflictException,
    );

    categorySpies.findByNameKey.mockResolvedValue(categoryFixture());
    await setup.execute({ ...base, name: 'FOOD' });
    expect(categorySpies.update).toHaveBeenCalled();
  });

  it('SHOULD archive without a name check AND refuse to reactivate over a name in use', async () => {
    await setup.execute({ ...base, archived: true });
    expect(categorySpies.findByNameKey).not.toHaveBeenCalled();
    expect(categorySpies.update).toHaveBeenCalledWith('cat-1', { archived: true });

    categorySpies.findById.mockResolvedValue(categoryFixture({ archived: true }));
    categorySpies.findByNameKey.mockResolvedValue(categoryFixture({ id: 'other' }));
    await expect(setup.execute({ ...base, archived: false })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('SHOULD refuse an icon outside the catalog, answer 404 when unreadable AND 422 on an archived family', async () => {
    await expect(
      setup.execute({ ...base, icon: 'nope', iconCatalog: ['food'] }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    categorySpies.findById.mockResolvedValue(categoryFixture({ ownerId: 'other' }));
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);

    categorySpies.findById.mockResolvedValue(
      categoryFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        id: 'cat-1',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
