import { TripTravelerKind } from '@travel/domain/enum';

import { owners, setup, spies, splitSpies, tripFixture } from './index.mocks';

function tripWithGuests() {
  const trip = tripFixture();

  return {
    ...trip,
    travelers: [
      ...trip.travelers,
      {
        formerMember: false,
        id: 'tr-3',
        kind: TripTravelerKind.GUEST,
        name: 'Guest Two',
        travelModeOff: false,
        userId: null,
      },
    ],
  };
}
const base = { accessibleOwners: owners, tripId: 'trip-1', userId: 'user-1' };

describe('execute', () => {
  it('SHOULD replace the groups AND name a group after its first two people when no name came', async () => {
    spies.findById.mockResolvedValue(tripWithGuests());

    await setup.execute({ ...base, groups: [{ travelerIds: ['tr-2', 'tr-3'] }] });

    expect(splitSpies.replaceGroups).toHaveBeenCalledWith('trip-1', [
      { name: 'Guest One e Guest Two', travelerIds: ['tr-2', 'tr-3'] },
    ]);
  });

  it('SHOULD keep the id of a stored group AND drop an unknown id', async () => {
    spies.findById.mockResolvedValue(tripWithGuests());
    splitSpies.findGroups.mockResolvedValue([
      { id: 'g-1', name: 'Old', position: 0, travelerIds: ['tr-2', 'tr-3'] },
    ]);

    await setup.execute({
      ...base,
      groups: [{ id: 'g-1', name: 'Friends', travelerIds: ['tr-2', 'tr-3'] }],
    });

    expect(splitSpies.replaceGroups).toHaveBeenCalledWith('trip-1', [
      { id: 'g-1', name: 'Friends', travelerIds: ['tr-2', 'tr-3'] },
    ]);
  });

  it('SHOULD refuse a group with a household member', async () => {
    spies.findById.mockResolvedValue(tripWithGuests());

    await expect(
      setup.execute({ ...base, groups: [{ name: 'x', travelerIds: ['tr-1', 'tr-2'] }] }),
    ).rejects.toMatchObject({ response: { code: 'SPLIT_GROUP_INVALID' } });
    expect(splitSpies.replaceGroups).not.toHaveBeenCalled();
  });
});
