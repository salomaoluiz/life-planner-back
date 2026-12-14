import { BadRequestException } from '@nestjs/common';

import { PackingQuantityMode } from '@travel/domain/enum';

import {
  archivedOwners,
  owners,
  packingItemFixture,
  packingSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  category: ' Clothes ',
  name: '  Socks ',
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('CreatePackingItemsUseCase', () => {
  beforeEach(() => {
    packingSpies.countByTrip.mockResolvedValue(0);
    packingSpies.createMany.mockImplementation(async (_t: string, items: unknown[]) =>
      items.map((_, index) => packingItemFixture({ id: `p-${index}` })),
    );
  });

  it('SHOULD create one shared item with normalized text AND keys', async () => {
    await setup.execute(base);

    expect(packingSpies.createMany).toHaveBeenCalledWith(
      'trip-1',
      [
        expect.objectContaining({
          category: 'Clothes',
          categoryKey: 'clothes',
          name: 'Socks',
          nameKey: 'socks',
          travelerId: null,
        }),
      ],
      'user-1',
    );
  });
  it('SHOULD create one item per traveler for perTraveler', async () => {
    const result = await setup.execute({ ...base, perTraveler: true });

    expect(result.items).toHaveLength(2);
    expect(
      packingSpies.createMany.mock.calls[0][1].map(
        (item: { travelerId: string }) => item.travelerId,
      ),
    ).toEqual(['tr-1', 'tr-2']);
  });
  it('SHOULD write nothing when the batch passes 300 items', async () => {
    packingSpies.countByTrip.mockResolvedValue(299);

    await expect(setup.execute({ ...base, perTraveler: true })).rejects.toMatchObject({
      response: { code: 'TRIP_PACKING_LIMIT', count: 301, limit: 300 },
    });
    expect(packingSpies.createMany).not.toHaveBeenCalled();
  });
  it('SHOULD refuse a stranger traveler, a bad quantity, perTraveler with a whose AND a read only trip', async () => {
    await expect(setup.execute({ ...base, travelerId: 'nope' })).rejects.toMatchObject({
      response: { code: 'PACKING_TRAVELER_INVALID' },
    });
    await expect(
      setup.execute({ ...base, quantity: 3, quantityMode: PackingQuantityMode.NONE }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup.execute({ ...base, perTraveler: true, travelerId: 'tr-1' }),
    ).rejects.toBeDefined();
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    tripSpies.findById.mockResolvedValue(tripFixture({ status: 'CANCELLED' as never }));
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_CANCELLED_READ_ONLY' },
    });
  });
  it('SHOULD accept a whose of the trip AND a per day quantity with a cap', async () => {
    await setup.execute({
      ...base,
      quantity: 1,
      quantityMax: 7,
      quantityMode: PackingQuantityMode.PER_DAY,
      toBuy: true,
      travelerId: 'tr-2',
    });

    expect(packingSpies.createMany.mock.calls[0][1][0]).toMatchObject({
      quantity: 1,
      quantityMax: 7,
      quantityMode: 'PER_DAY',
      toBuy: true,
      travelerId: 'tr-2',
    });
  });
});
