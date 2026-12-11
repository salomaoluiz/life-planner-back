import { archivedOwners, owners, packingSpies, setup } from './index.mocks';

const base = { accessibleOwners: owners, tripId: 'trip-1' };

describe('UnpackTripItemsUseCase', () => {
  beforeEach(() => {
    packingSpies.unpack.mockResolvedValue(4);
  });

  it('SHOULD clear every item for ALL, the shared ones for SHARED AND one traveler for TRAVELER', async () => {
    await expect(setup.execute({ ...base, scope: 'ALL' })).resolves.toEqual({ unpacked: 4 });
    await setup.execute({ ...base, scope: 'SHARED' });
    await setup.execute({ ...base, scope: 'TRAVELER', travelerId: 'tr-1' });

    expect(packingSpies.unpack).toHaveBeenNthCalledWith(1, 'trip-1', undefined);
    expect(packingSpies.unpack).toHaveBeenNthCalledWith(2, 'trip-1', null);
    expect(packingSpies.unpack).toHaveBeenNthCalledWith(3, 'trip-1', 'tr-1');
  });
  it('SHOULD refuse a traveler of another trip, a missing traveler AND a read only owner', async () => {
    await expect(
      setup.execute({ ...base, scope: 'TRAVELER', travelerId: 'nope' }),
    ).rejects.toMatchObject({
      response: { code: 'PACKING_TRAVELER_INVALID' },
    });
    await expect(setup.execute({ ...base, scope: 'TRAVELER' })).rejects.toBeDefined();
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners, scope: 'ALL' }),
    ).rejects.toBeDefined();
  });
});
