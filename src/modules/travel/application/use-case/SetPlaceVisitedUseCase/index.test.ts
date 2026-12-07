import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';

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

describe('SetPlaceVisitedUseCase', () => {
  it('SHOULD store the visit with rating and recommend', async () => {
    placeSpies.setVisit.mockResolvedValue(placeFixture());

    await setup.execute({
      accessibleOwners: owners,
      id: 'place-1',
      rating: 4,
      recommend: true,
      visitedOn: '2027-04-14',
    });

    expect(placeSpies.setVisit).toHaveBeenCalledWith('place-1', {
      rating: 4,
      recommend: true,
      visitedOn: '2027-04-14',
    });
  });

  it('SHOULD accept any date without rating or recommend (no opinion)', async () => {
    placeSpies.setVisit.mockResolvedValue(placeFixture());

    await setup.execute({ accessibleOwners: owners, id: 'place-1', visitedOn: '2020-01-01' });

    expect(placeSpies.setVisit).toHaveBeenCalledWith('place-1', {
      rating: null,
      recommend: null,
      visitedOn: '2020-01-01',
    });
  });

  it('SHOULD refuse a rating out of 1 to 5 (400) AND an archived family (422)', async () => {
    await expect(
      setup.execute({
        accessibleOwners: owners,
        id: 'place-1',
        rating: 6,
        visitedOn: '2027-04-14',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(
      setup.execute({ accessibleOwners: archivedFamily, id: 'place-1', visitedOn: '2027-04-14' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
