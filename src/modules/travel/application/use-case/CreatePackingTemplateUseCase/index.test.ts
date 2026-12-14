import { ConflictException, ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { PackingQuantityMode } from '@travel/domain/enum';

import {
  archivedOwners,
  owners,
  packingTemplateFixture,
  setup,
  templateSpies,
} from './index.mocks';

const item = { category: 'Clothes', name: 'Socks', perTraveler: false };
const base = {
  accessibleOwners: owners,
  items: [item],
  name: '  My   bag ',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  userId: 'user-1',
};

describe('CreatePackingTemplateUseCase', () => {
  beforeEach(() => {
    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.countByOwner.mockResolvedValue(0);
    templateSpies.create.mockResolvedValue(packingTemplateFixture());
  });

  it('SHOULD create the template with a normalized name AND its key', async () => {
    await setup.execute(base);

    expect(templateSpies.create).toHaveBeenCalledWith({
      createdBy: 'user-1',
      items: [
        {
          category: 'Clothes',
          name: 'Socks',
          notes: null,
          perTraveler: false,
          quantity: null,
          quantityMax: null,
          quantityMode: 'NONE',
        },
      ],
      name: 'My bag',
      nameKey: 'my bag',
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });
  });
  it('SHOULD refuse a used name (409), the 51st template AND an empty list', async () => {
    templateSpies.findByNameKey.mockResolvedValue(packingTemplateFixture());
    await expect(setup.execute(base)).rejects.toBeInstanceOf(ConflictException);

    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.countByOwner.mockResolvedValue(50);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'PACKING_TEMPLATES_LIMIT' },
    });

    templateSpies.countByOwner.mockResolvedValue(0);
    await expect(setup.execute({ ...base, items: [] })).rejects.toMatchObject({
      response: { code: 'PACKING_TEMPLATE_EMPTY' },
    });
  });
  it('SHOULD refuse a quantity that does not fit its mode', async () => {
    await expect(
      setup.execute({ ...base, items: [{ ...item, quantityMode: PackingQuantityMode.FIXED }] }),
    ).rejects.toMatchObject({ response: { code: 'PACKING_TEMPLATE_QUANTITY' } });
  });
  it('SHOULD refuse an owner the user does not belong to AND an archived family', async () => {
    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();
  });
});
