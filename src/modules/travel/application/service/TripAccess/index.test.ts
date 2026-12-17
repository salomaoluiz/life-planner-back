import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import {
  ensureOwnerWritable,
  isArchived,
  loadReadableTrip,
  toTripView,
  tripRefusal,
} from './index';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

describe('TripAccess', () => {
  it('SHOULD load a readable trip AND answer 404 for a missing or unreadable one', async () => {
    const spies = tripRepositorySpies();
    const trip = tripFixture();

    spies.findById.mockResolvedValueOnce(trip);
    await expect(loadReadableTrip(spies, owners, 'trip-1')).resolves.toBe(trip);

    spies.findById.mockResolvedValueOnce(null);
    await expect(loadReadableTrip(spies, owners, 'x')).rejects.toThrow(NotFoundException);

    spies.findById.mockResolvedValueOnce(tripFixture({ ownerId: 'someone' }));
    await expect(loadReadableTrip(spies, owners, 'trip-1')).rejects.toThrow(NotFoundException);
  });

  it('SHOULD refuse writes on an archived family only', () => {
    expect(isArchived(owners, { owner: OwnerType.FAMILY, ownerId: 'fam-1' })).toBe(true);
    expect(() =>
      ensureOwnerWritable(owners, { owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    ).toThrow(UnprocessableEntityException);
    expect(() =>
      ensureOwnerWritable(owners, { owner: OwnerType.USER, ownerId: 'user-1' }),
    ).not.toThrow();
  });

  it('SHOULD build 422 refusals with a code', () => {
    expect(tripRefusal('X', 'msg').getResponse()).toEqual({
      code: 'X',
      message: 'msg',
      statusCode: 422,
    });
  });

  it('SHOULD add the suggestion to the view, never for an archived family', () => {
    const started = tripFixture({ startDate: '2027-04-01' });

    expect(toTripView(started, owners, '2027-04-05')).toMatchObject({
      readOnly: false,
      suggestedStatus: TripStatus.IN_PROGRESS,
    });
    expect(toTripView(started, owners, '2027-03-01')).not.toHaveProperty('suggestedStatus');

    const archived = tripFixture({
      owner: OwnerType.FAMILY,
      ownerId: 'fam-1',
      startDate: '2027-04-01',
    });

    expect(toTripView(archived, owners, '2027-04-05')).toEqual({
      ...archived,
      closingAvailable: false,
      readOnly: true,
    });
    expect(
      toTripView(tripFixture({ endDate: '2027-04-05' }), owners, '2027-04-05').closingAvailable,
    ).toBe(true);
  });
});
