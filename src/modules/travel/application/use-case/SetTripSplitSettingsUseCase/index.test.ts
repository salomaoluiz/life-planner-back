import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripShareDefaultRule, TripStatus, TripTravelerKind } from '@travel/domain/enum';

import { owners, setup, spies, splitSpies, tripFixture } from './index.mocks';

const input = {
  accessibleOwners: owners,
  defaultRule: TripShareDefaultRule.NONE,
  enabled: true,
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('execute', () => {
  it('SHOULD save the settings of a trip with a guest', async () => {
    await setup.execute(input);

    expect(splitSpies.saveSettings).toHaveBeenCalledWith(
      'trip-1',
      { defaultRule: 'NONE', enabled: true },
      'user-1',
    );
  });

  it('SHOULD refuse with SPLIT_NOT_AVAILABLE when everyone is in the household', async () => {
    const trip = tripFixture();

    spies.findById.mockResolvedValue({
      ...trip,
      travelers: trip.travelers.map((traveler) => ({ ...traveler, kind: TripTravelerKind.MEMBER })),
    });

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'SPLIT_NOT_AVAILABLE' },
    });
    expect(splitSpies.saveSettings).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a cancelled trip AND an archived family', async () => {
    spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'TRIP_CANCELLED_READ_ONLY' },
    });

    spies.findById.mockResolvedValue(tripFixture());
    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
      }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
