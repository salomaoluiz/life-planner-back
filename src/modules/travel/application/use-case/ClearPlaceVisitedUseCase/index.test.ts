import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  archivedFamily,
  owners,
  placeFixture,
  placeSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

describe('ClearPlaceVisitedUseCase', () => {
  it('SHOULD clear the visit of the place', async () => {
    placeSpies.clearVisit.mockResolvedValue(placeFixture());

    await expect(setup.execute({ accessibleOwners: owners, id: 'place-1' })).resolves.toEqual(
      placeFixture(),
    );
    expect(placeSpies.clearVisit).toHaveBeenCalledWith('place-1');
  });

  it('SHOULD answer 404 for a missing place AND 422 on an archived family', async () => {
    placeSpies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(
      setup.execute({ accessibleOwners: archivedFamily, id: 'place-1' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
