import { ConflictException } from '@nestjs/common';

import { itinerarySpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, date: '2027-04-14', tripId: 'trip-1' };

describe('ReorderItineraryDayUseCase', () => {
  it('SHOULD save the new order of the day', async () => {
    await expect(setup.execute({ ...base, itemIds: ['b', 'a'] })).resolves.toEqual({
      date: '2027-04-14',
      items: ['b', 'a'],
    });
    expect(itinerarySpies.setOrder).toHaveBeenCalledWith(['b', 'a']);
  });

  it('SHOULD answer 409 ITINERARY_ORDER_STALE when the ids are not the current ones', async () => {
    await expect(setup.execute({ ...base, itemIds: ['b'] })).rejects.toThrow(ConflictException);
    await expect(setup.execute({ ...base, itemIds: ['b', 'z'] })).rejects.toMatchObject({
      response: { code: 'ITINERARY_ORDER_STALE' },
    });
    expect(itinerarySpies.setOrder).not.toHaveBeenCalled();
  });
});
