import { TripShareTargetKind } from '@travel/domain/enum';

import { setup, spies, splitSpies, tripFixture } from './index.mocks';

const target = { id: 'tx-1', kind: TripShareTargetKind.TRANSACTION };

describe('execute', () => {
  it('SHOULD give a linked target an equal share with every traveler when the rule is EQUAL_ALL', async () => {
    splitSpies.findSettings.mockResolvedValue({ defaultRule: 'EQUAL_ALL', enabled: true });

    await expect(setup.execute({ targets: [target], tripId: 'trip-1' })).resolves.toBe(1);
    expect(splitSpies.writeShares).toHaveBeenCalledWith(
      'trip-1',
      {
        deletes: [],
        upserts: [
          expect.objectContaining({
            mode: 'EQUAL',
            people: [
              expect.objectContaining({ travelerId: 'tr-1' }),
              expect.objectContaining({ travelerId: 'tr-2' }),
            ],
            state: 'SHARED',
          }),
        ],
      },
      null,
    );
  });

  it('SHOULD write nothing with the rule NONE, when disabled or without targets', async () => {
    splitSpies.findSettings.mockResolvedValue({ defaultRule: 'NONE', enabled: true });
    await expect(setup.execute({ targets: [target], tripId: 'trip-1' })).resolves.toBe(0);

    splitSpies.findSettings.mockResolvedValue({ defaultRule: 'EQUAL_ALL', enabled: false });
    await expect(setup.execute({ targets: [target], tripId: 'trip-1' })).resolves.toBe(0);
    await expect(setup.execute({ targets: [], tripId: 'trip-1' })).resolves.toBe(0);
    expect(splitSpies.writeShares).not.toHaveBeenCalled();
  });

  it('SHOULD keep a target that already has a share AND ignore a missing trip', async () => {
    splitSpies.findSettings.mockResolvedValue({ defaultRule: 'EQUAL_ALL', enabled: true });
    splitSpies.findShares.mockResolvedValue([{ target }]);

    await expect(setup.execute({ targets: [target], tripId: 'trip-1' })).resolves.toBe(0);

    spies.findById.mockResolvedValue(null);
    await expect(setup.execute({ targets: [target], tripId: 'x' })).resolves.toBe(0);
  });

  it('SHOULD write nothing when the trip has no guest', async () => {
    splitSpies.findSettings.mockResolvedValue({ defaultRule: 'EQUAL_ALL', enabled: true });
    spies.findById.mockResolvedValue(
      tripFixture({ travelers: tripFixture().travelers.slice(0, 1) }),
    );

    await expect(setup.execute({ targets: [target], tripId: 'trip-1' })).resolves.toBe(0);
  });
});
