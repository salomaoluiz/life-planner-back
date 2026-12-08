import { BadRequestException, NotFoundException } from '@nestjs/common';

import { itemFixture, itinerarySpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'b' };

describe('UpdateItineraryItemUseCase', () => {
  it('SHOULD refuse to edit a booking item (spec 151 FR 17)', async () => {
    itinerarySpies.findItem.mockResolvedValue(
      itemFixture({
        bookingEvent: 'START' as never,
        bookingId: 'book-1',
        id: 'b',
        kind: 'BOOKING' as never,
      }),
    );

    await expect(setup.execute({ ...base, notes: 'x' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_BOOKING_ITEM' },
    });
  });

  it('SHOULD keep the order when only the note changes', async () => {
    const result = await setup.execute({ ...base, notes: 'x' });

    expect(result.days).toEqual([{ date: '2027-04-14', items: ['a', 'b', 'c'] }]);
    expect(itinerarySpies.setOrder).not.toHaveBeenCalled();
  });

  it('SHOULD re-place the item by time when the start time changes', async () => {
    const result = await setup.execute({ ...base, startTime: '18:00' });

    expect(result.days[0].items).toEqual(['a', 'c', 'b']);
    expect(itinerarySpies.setOrder).toHaveBeenCalledWith(['a', 'c', 'b']);
  });

  it('SHOULD keep the place when the time is set on a day without other timed items', async () => {
    itinerarySpies.listItems.mockResolvedValue([
      itemFixture({ id: 'a', position: 0 }),
      itemFixture({ id: 'b', position: 1 }),
    ]);

    const result = await setup.execute({ ...base, startTime: '10:00' });

    expect(result.days[0].items).toEqual(['a', 'b']);
  });

  it('SHOULD move to another day at the end, or by time, returning both days', async () => {
    const end = await setup.execute({ ...base, day: '2027-04-15' });

    expect(end.days).toEqual([
      { date: '2027-04-15', items: ['d', 'b'] },
      { date: '2027-04-14', items: ['a', 'c'] },
    ]);
    expect(itinerarySpies.setOrder).toHaveBeenCalledWith(['a', 'c']);
  });

  it('SHOULD move with an explicit position', async () => {
    const result = await setup.execute({ ...base, day: '2027-04-15', position: 0 });

    expect(result.days[0].items).toEqual(['b', 'd']);
  });

  it('SHOULD refuse a move out of the dates, a bad time AND a full day', async () => {
    await expect(setup.execute({ ...base, day: '2027-06-01' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_DAY_OUT_OF_RANGE' },
    });
    await expect(setup.execute({ ...base, endTime: '10:00' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_TIME_INVALID' },
    });

    itinerarySpies.listItems.mockResolvedValue(
      Array.from({ length: 40 }, (_, index) =>
        itemFixture({ day: '2027-04-15', id: `i${index}`, position: index }),
      ),
    );

    await expect(setup.execute({ ...base, day: '2027-04-15' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_DAY_LIMIT' },
    });
  });

  it('SHOULD edit in place an item outside the trip dates', async () => {
    itinerarySpies.findItem.mockResolvedValue(itemFixture({ day: '2027-06-01', id: 'b' }));
    itinerarySpies.listItems.mockResolvedValue([itemFixture({ day: '2027-06-01', id: 'b' })]);

    await expect(setup.execute({ ...base, notes: 'ok' })).resolves.toBeDefined();
  });

  it('SHOULD answer 404 for a missing item AND 400 when a place goes to a note', async () => {
    itinerarySpies.findItem.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toThrow(NotFoundException);

    itinerarySpies.findItem.mockResolvedValue(itemFixture({ id: 'b' }));

    await expect(setup.execute({ ...base, placeId: 'place-1' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
