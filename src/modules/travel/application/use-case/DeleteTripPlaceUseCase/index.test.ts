import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { archivedFamily, owners, placeSpies, setup, tripFixture, tripSpies } from './index.mocks';

describe('DeleteTripPlaceUseCase', () => {
  it('SHOULD delete the place', async () => {
    await setup.execute({ accessibleOwners: owners, id: 'place-1' });

    expect(placeSpies.deleteById).toHaveBeenCalledWith('place-1');
  });

  it('SHOULD answer 404 WHEN the place is missing OR its trip is not readable', async () => {
    placeSpies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-9' }),
    );
    await expect(setup.execute({ accessibleOwners: owners, id: 'place-1' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('SHOULD refuse on an archived family (422)', async () => {
    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await expect(
      setup.execute({ accessibleOwners: archivedFamily, id: 'place-1' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(placeSpies.deleteById).not.toHaveBeenCalled();
  });
});
