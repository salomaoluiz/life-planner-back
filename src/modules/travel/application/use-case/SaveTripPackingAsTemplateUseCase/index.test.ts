import { ConflictException, ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  archivedOwners,
  owners,
  packingItemFixture,
  packingSpies,
  packingTemplateFixture,
  setup,
  templateSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  name: ' My  bag ',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('SaveTripPackingAsTemplateUseCase', () => {
  beforeEach(() => {
    packingSpies.listByTrip.mockResolvedValue([
      packingItemFixture({ id: '1', travelerId: 'tr-1' }),
      packingItemFixture({ id: '2', travelerId: 'tr-2' }),
    ]);
    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.countByOwner.mockResolvedValue(0);
    templateSpies.create.mockResolvedValue(packingTemplateFixture());
  });

  it('SHOULD save the items merged per traveler under a normalized name', async () => {
    await setup.execute(base);

    expect(templateSpies.create).toHaveBeenCalledWith({
      createdBy: 'user-1',
      items: [expect.objectContaining({ name: 'Socks', perTraveler: true })],
      name: 'My bag',
      nameKey: 'my bag',
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });
  });
  it('SHOULD refuse a used name, the 51st template AND an empty list', async () => {
    templateSpies.findByNameKey.mockResolvedValue(packingTemplateFixture());
    await expect(setup.execute(base)).rejects.toBeInstanceOf(ConflictException);

    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.countByOwner.mockResolvedValue(50);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'PACKING_TEMPLATES_LIMIT' },
    });

    packingSpies.listByTrip.mockResolvedValue([]);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'PACKING_TEMPLATE_EMPTY' },
    });
  });
  it('SHOULD refuse more than 200 distinct items', async () => {
    packingSpies.listByTrip.mockResolvedValue(
      Array.from({ length: 201 }, (_, index) =>
        packingItemFixture({ id: `${index}`, nameKey: `n${index}` }),
      ),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'PACKING_TEMPLATE_TOO_LARGE' },
    });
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
