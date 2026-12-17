import { NotFoundException } from '@nestjs/common';

import {
  archivedOwners,
  owners,
  packingItemFixture,
  packingSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = { accessibleOwners: owners, tripId: 'trip-1' };

describe('GetTripPackingUseCase', () => {
  it('SHOULD return the items sorted, the counts, the categories AND the trip days', async () => {
    packingSpies.listByTrip.mockResolvedValue([
      packingItemFixture({ id: 'b', name: 'Shirt', packedAt: new Date() }),
      packingItemFixture({ id: 'a', name: 'Belt', toBuy: true }),
      packingItemFixture({ category: 'Afazeres', categoryKey: 'afazeres', id: 'c', name: 'Zip' }),
    ]);

    const result = await setup.execute(base);

    expect(result.items.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(result.counts).toEqual({ packed: 1, toBuy: 1, total: 3 });
    expect(result.categories.map((category) => category.key)).toEqual(['clothes', 'afazeres']);
    expect(result.tripDays).toBe(15);
    expect(result.canWrite).toBe(true);
  });
  it('SHOULD answer only the grouped counts for summary AND read no items', async () => {
    packingSpies.countCategories.mockResolvedValue([
      { category: 'Clothes', categoryKey: 'clothes', packed: 2, toBuy: 1, total: 5 },
    ]);

    const result = await setup.execute({ ...base, summary: true });

    expect(result.items).toEqual([]);
    expect(result.counts).toEqual({ packed: 2, toBuy: 1, total: 5 });
    expect(packingSpies.listByTrip).not.toHaveBeenCalled();
  });
  it('SHOULD flag read only for an archived family AND a cancelled trip', async () => {
    packingSpies.listByTrip.mockResolvedValue([]);

    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).resolves.toMatchObject({ canWrite: false });

    tripSpies.findById.mockResolvedValue(tripFixture({ status: 'CANCELLED' as never }));
    await expect(setup.execute(base)).resolves.toMatchObject({ canWrite: false });
  });
  it('SHOULD answer 404 for a trip the user cannot read', async () => {
    tripSpies.findById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    tripSpies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
