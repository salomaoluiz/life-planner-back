import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('GetActiveTravelModeTripsUseCase (spec 145 FR 4, 5)', () => {
  it('SHOULD read ONE query AND answer the trips with the first as the default', async () => {
    spies.findActiveTravelModeTrips.mockResolvedValue([
      tripFixture({ currency: 'EUR', id: 'latest', status: TripStatus.IN_PROGRESS }),
      tripFixture({ id: 'earlier', status: TripStatus.IN_PROGRESS }),
    ]);

    const result = await setup.execute({ accessibleOwners: owners, userId: 'user-1' });

    expect(spies.findActiveTravelModeTrips).toHaveBeenCalledTimes(1);
    expect(spies.findActiveTravelModeTrips).toHaveBeenCalledWith('user-1');
    expect(result.defaultTripId).toBe('latest');
    expect(result.trips).toEqual([
      {
        color: '#4F5BD5',
        currency: 'EUR',
        endDate: '2027-04-26',
        icon: 'airplane',
        id: 'latest',
        name: 'Portugal trip',
        startDate: '2027-04-12',
      },
      expect.objectContaining({ currency: null, id: 'earlier' }),
    ]);
  });

  it('SHOULD leave out the trips of an archived family AND answer no default WHEN none is left', async () => {
    spies.findActiveTravelModeTrips.mockResolvedValue([
      tripFixture({ id: 'old', owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    ]);

    expect(await setup.execute({ accessibleOwners: owners, userId: 'user-1' })).toEqual({
      defaultTripId: null,
      trips: [],
    });
  });
});
