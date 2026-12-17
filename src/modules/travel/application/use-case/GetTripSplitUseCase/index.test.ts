import { NotFoundException } from '@nestjs/common';

import { TripTravelerKind } from '@travel/domain/enum';

import { owners, setup, spies, splitSpies, tripFixture, viewTargetFixture } from './index.mocks';

const base = {
  accessibleOwners: owners,
  blocked: [],
  missingRate: ['EUR|2027-04-13'],
  tripId: 'trip-1',
};

describe('execute', () => {
  it('SHOULD answer without a view when the trip has only household members', async () => {
    const trip = tripFixture();

    spies.findById.mockResolvedValue({
      ...trip,
      travelers: trip.travelers.map((traveler) => ({ ...traveler, kind: TripTravelerKind.MEMBER })),
    });

    const result = await setup.execute({ ...base, targets: [] });

    expect(result.context.available).toBe(false);
    expect(result.view).toBeNull();
    expect(splitSpies.findShares).not.toHaveBeenCalled();
  });

  it('SHOULD build the view from the targets, the shares and the guest expenses', async () => {
    const result = await setup.execute({ ...base, targets: [viewTargetFixture()] });

    expect(result.context.available).toBe(true);
    expect(result.view?.items).toHaveLength(1);
    expect(result.view?.items[0].state).toBe('UNDECIDED');
    expect(result.view?.totals.householdCost).toBe(10000);
    expect(result.missingRate).toEqual(['EUR|2027-04-13']);
  });

  it('SHOULD answer 404 for a trip the caller cannot read', async () => {
    spies.findById.mockResolvedValue(null);

    await expect(setup.execute({ ...base, targets: [] })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute({ ...base, targets: [] })).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
