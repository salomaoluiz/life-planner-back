import { UnprocessableEntityException } from '@nestjs/common';

import { accessibleOwners } from '@finance/domain/entity/mocks/TripLink.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { resolveTripLink } from './index';

const trip = { id: 'trip-1', owner: OwnerType.FAMILY, ownerId: 'fam-1' };

describe('resolveTripLink (spec 144 rule 8)', () => {
  it('SHOULD return nothing WHEN no trip is named', () => {
    expect(resolveTripLink(undefined, accessibleOwners, [])).toBeUndefined();
  });

  it('SHOULD return the trip id WHEN every owner of the new row may be linked', () => {
    expect(
      resolveTripLink(trip, accessibleOwners, [
        { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
        { owner: OwnerType.USER, ownerId: 'user-1' },
      ]),
    ).toBe('trip-1');
  });

  it('SHOULD refuse a row of another member', () => {
    expect(() =>
      resolveTripLink(trip, accessibleOwners, [{ owner: OwnerType.USER, ownerId: 'user-2' }]),
    ).toThrow(UnprocessableEntityException);
  });

  it('SHOULD refuse a write on an archived family', () => {
    expect(() =>
      resolveTripLink(trip, [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }], []),
    ).toThrow(UnprocessableEntityException);
  });

  it('SHOULD refuse WHEN the caller has no personal owner', () => {
    expect(() =>
      resolveTripLink(
        trip,
        [{ owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        [{ owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      ),
    ).toThrow(UnprocessableEntityException);
  });
});
