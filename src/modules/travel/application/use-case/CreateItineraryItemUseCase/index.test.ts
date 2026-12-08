import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { TripItineraryItemKind } from '@travel/domain/enum';

import {
  archivedFamily,
  itemFixture,
  itinerarySpies,
  owners,
  placeFixture,
  placeSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  day: '2027-04-14',
  kind: TripItineraryItemKind.NOTE,
  title: 'Check-out',
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('CreateItineraryItemUseCase', () => {
  it('SHOULD append an untimed item to the end of the day', async () => {
    itinerarySpies.listItems.mockResolvedValue([
      itemFixture({ id: 'a', position: 0 }),
      itemFixture({ id: 'b', position: 1 }),
    ]);

    const result = await setup.execute(base);

    expect(result.day).toEqual({ date: '2027-04-14', items: ['a', 'b', 'new'] });
    expect(result.item.position).toBe(2);
    expect(itinerarySpies.setOrder).toHaveBeenCalledWith(['a', 'b', 'new']);
  });

  it('SHOULD place a timed item before the first item that starts later', async () => {
    itinerarySpies.listItems.mockResolvedValue([
      itemFixture({ id: 'a', position: 0, startTime: '09:00' }),
      itemFixture({ id: 'b', position: 1, startTime: '14:00' }),
    ]);

    const result = await setup.execute({ ...base, startTime: '11:00' });

    expect(result.day.items).toEqual(['a', 'new', 'b']);
  });

  it('SHOULD let an explicit position win over the time', async () => {
    itinerarySpies.listItems.mockResolvedValue([
      itemFixture({ id: 'a', position: 0, startTime: '09:00' }),
      itemFixture({ id: 'b', position: 1, startTime: '14:00' }),
    ]);

    const result = await setup.execute({ ...base, position: 0, startTime: '11:00' });

    expect(result.day.items).toEqual(['new', 'a', 'b']);
  });

  it('SHOULD create a place item of the same trip AND refuse a foreign place', async () => {
    await expect(
      setup.execute({
        ...base,
        kind: TripItineraryItemKind.PLACE,
        placeId: 'place-1',
        title: undefined,
      }),
    ).resolves.toBeDefined();

    placeSpies.findById.mockResolvedValue(placeFixture({ tripId: 'other' }));

    await expect(
      setup.execute({
        ...base,
        kind: TripItineraryItemKind.PLACE,
        placeId: 'place-1',
        title: undefined,
      }),
    ).rejects.toMatchObject({ response: { code: 'ITINERARY_PLACE_INVALID' } });
  });

  it('SHOULD refuse a bad time, a day out of range AND the limits', async () => {
    await expect(setup.execute({ ...base, endTime: '10:00' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_TIME_INVALID' },
    });
    await expect(setup.execute({ ...base, day: '2027-05-30' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_DAY_OUT_OF_RANGE' },
    });

    itinerarySpies.countByTrip.mockResolvedValue(600);

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ITINERARY_TRIP_LIMIT' },
    });

    itinerarySpies.countByTrip.mockResolvedValue(10);
    itinerarySpies.listItems.mockResolvedValue(
      Array.from({ length: 40 }, (_, index) => itemFixture({ id: `i${index}`, position: index })),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ITINERARY_DAY_LIMIT' },
    });
  });

  it('SHOULD answer 404 for an unreadable trip AND 422 for an archived family', async () => {
    tripSpies.findById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toThrow(NotFoundException);

    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: 'FAMILY' as never, ownerId: 'fam-1' }),
    );

    await expect(setup.execute({ ...base, accessibleOwners: archivedFamily })).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('SHOULD accept an item on a DONE trip', async () => {
    tripSpies.findById.mockResolvedValue(tripFixture({ status: 'DONE' as never }));

    await expect(setup.execute(base)).resolves.toBeDefined();
  });
});
