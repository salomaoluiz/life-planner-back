import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { categoryFixture, categorySpies, owners, setup } from './index.mocks';

const base = {
  accessibleOwners: owners,
  color: '#E8590C',
  icon: 'food',
  iconCatalog: ['food', 'beach'],
  name: '  Wine   bars ',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
};

describe('CreatePlaceCategoryUseCase', () => {
  beforeEach(() => {
    categorySpies.findByNameKey.mockResolvedValue(null);
    categorySpies.countByOwner.mockResolvedValue(0);
    categorySpies.create.mockResolvedValue(categoryFixture());
  });

  it('SHOULD create the category with a normalized name AND its key', async () => {
    await setup.execute(base);

    expect(categorySpies.create).toHaveBeenCalledWith({
      color: '#E8590C',
      icon: 'food',
      name: 'Wine bars',
      nameKey: 'wine bars',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      suggestionKey: null,
    });
  });

  it('SHOULD refuse a name already used by an active category (409)', async () => {
    categorySpies.findByNameKey.mockResolvedValue(categoryFixture());

    await expect(setup.execute(base)).rejects.toBeInstanceOf(ConflictException);
    expect(categorySpies.create).not.toHaveBeenCalled();
  });

  it('SHOULD refuse the 101st category, an icon outside the catalog AND a bad color', async () => {
    categorySpies.countByOwner.mockResolvedValue(100);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(UnprocessableEntityException);

    categorySpies.countByOwner.mockResolvedValue(0);
    await expect(setup.execute({ ...base, icon: 'nope' })).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    await expect(setup.execute({ ...base, color: 'red' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('SHOULD refuse an owner the caller is not part of (403) AND an archived family (422)', async () => {
    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        ownerId: 'fam-1',
        ownerType: OwnerType.FAMILY,
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
