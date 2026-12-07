import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPlacePriority } from '@travel/domain/enum';

import {
  archivedFamily,
  categoryFixture,
  categorySpies,
  owners,
  placeFixture,
  placeSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = { accessibleOwners: owners, id: 'place-1' };

describe('UpdateTripPlaceUseCase', () => {
  beforeEach(() => {
    placeSpies.update.mockImplementation(async (_id, write) => placeFixture({ ...write }));
  });

  it('SHOULD keep what is not sent AND change what is', async () => {
    placeSpies.findById.mockResolvedValue(
      placeFixture({
        address: 'Rua A',
        cost: { amount: 100, currency: 'BRL' },
        mapsUrl: 'https://maps.app.goo.gl/x',
        name: 'Old',
        priority: TripPlacePriority.MUST,
      }),
    );

    await setup.execute({ ...base, name: 'New' });

    expect(placeSpies.update).toHaveBeenCalledWith('place-1', {
      address: 'Rua A',
      categoryId: null,
      cost: { amount: 100, currency: 'BRL' },
      destinationId: null,
      mapsUrl: 'https://maps.app.goo.gl/x',
      name: 'New',
      notes: null,
      openingHours: null,
      priority: TripPlacePriority.MUST,
    });
  });

  it('SHOULD clear optional fields sent as null (cost, destination, link, category)', async () => {
    placeSpies.findById.mockResolvedValue(
      placeFixture({
        categoryId: 'cat-1',
        cost: { amount: 100, currency: 'BRL' },
        destinationId: 'dest-1',
        mapsUrl: 'https://maps.app.goo.gl/x',
      }),
    );

    await setup.execute({
      ...base,
      categoryId: null,
      cost: null,
      destinationId: null,
      mapsUrl: null,
    });

    expect(placeSpies.update.mock.calls[0][1]).toMatchObject({
      categoryId: null,
      cost: null,
      destinationId: null,
      mapsUrl: null,
    });
  });

  it('SHOULD keep an archived category the place already has AND refuse moving to another archived one', async () => {
    placeSpies.findById.mockResolvedValue(placeFixture({ categoryId: 'cat-1' }));
    categorySpies.findById.mockResolvedValue(categoryFixture({ archived: true }));

    await setup.execute({ ...base, categoryId: 'cat-1', name: 'Again' });
    expect(placeSpies.update.mock.calls[0][1].categoryId).toBe('cat-1');

    categorySpies.findById.mockResolvedValue(categoryFixture({ archived: true, id: 'cat-2' }));
    await expect(setup.execute({ ...base, categoryId: 'cat-2' })).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('SHOULD answer 404 for a missing place AND 422 on an archived family', async () => {
    placeSpies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);

    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedFamily }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(placeSpies.update).not.toHaveBeenCalled();
  });
});
