import { NotFoundException } from '@nestjs/common';

import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { TripItineraryItemKind } from '@travel/domain/enum';

import {
  archivedFamily,
  bookingSpies,
  categoryFixture,
  categorySpies,
  dayFixture,
  itemFixture,
  itinerarySpies,
  owners,
  placeFixture,
  placeSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

// Fixture trip: 2027-04-12 to 2027-04-26 (15 days).
const base = { accessibleOwners: owners, id: 'trip-1', today: '2027-04-13' };

describe('GetTripItineraryUseCase', () => {
  it('SHOULD list every date of the trip, empty ones included, with the day settings', async () => {
    itinerarySpies.listDays.mockResolvedValue([
      dayFixture({ date: '2027-04-13', destinationId: 'd-1', title: 'Arrival' }),
    ]);
    itinerarySpies.listItems.mockResolvedValue([itemFixture({ day: '2027-04-13', id: 'a' })]);

    const result = await setup.execute(base);

    expect(result.days).toHaveLength(15);
    expect(result.days[1]).toMatchObject({
      destinationId: 'd-1',
      number: 2,
      title: 'Arrival',
    });
    expect(result.days[1].items.map((item) => item.id)).toEqual(['a']);
    expect(result.days[0]).toMatchObject({ destinationId: null, items: [], title: null });
    expect(result.counts).toEqual({ days: 15, items: 1, outside: 0, planned: 1, toSchedule: 0 });
    expect(result.canWrite).toBe(true);
  });

  it('SHOULD put items outside the dates apart AND list the places still to schedule', async () => {
    placeSpies.listByTrip.mockResolvedValue([
      placeFixture({ id: 'p-1' }),
      placeFixture({ id: 'p-2' }),
    ]);
    itinerarySpies.listItems.mockResolvedValue([
      itemFixture({
        day: '2027-04-13',
        id: 'a',
        kind: TripItineraryItemKind.PLACE,
        placeId: 'p-1',
        title: null,
      }),
      itemFixture({ day: '2027-05-02', id: 'b' }),
    ]);

    const result = await setup.execute(base);

    expect(result.toSchedule).toEqual(['p-2']);
    expect(result.outside).toEqual([
      { date: '2027-05-02', items: [expect.objectContaining({ id: 'b' })] },
    ]);
    expect(result.counts).toMatchObject({ items: 1, outside: 1, toSchedule: 1 });
  });

  it('SHOULD read the categories of the places once', async () => {
    placeSpies.listByTrip.mockResolvedValue([
      placeFixture({ categoryId: 'cat-1', id: 'p-1' }),
      placeFixture({ categoryId: 'cat-1', id: 'p-2' }),
    ]);
    categorySpies.findByIds.mockResolvedValue([categoryFixture()]);

    const result = await setup.execute(base);

    expect(categorySpies.findByIds).toHaveBeenCalledWith(['cat-1']);
    expect(result.categories).toHaveLength(1);
  });

  describe('summary', () => {
    const items = [
      itemFixture({
        day: '2027-04-13',
        id: 'a',
        kind: TripItineraryItemKind.PLACE,
        placeId: 'p-1',
        title: null,
      }),
      itemFixture({ day: '2027-04-14', id: 'b', startTime: '09:00', title: 'Train' }),
      itemFixture({ day: '2027-04-20', id: 'c' }),
    ];

    beforeEach(() => {
      itinerarySpies.listItems.mockResolvedValue(items);
      placeSpies.listByTrip.mockResolvedValue([
        placeFixture({ id: 'p-1', name: 'Lello' }),
        placeFixture({ id: 'p-2' }),
      ]);
    });

    it('SHOULD give the bookings AND the next booking event, naming a booking tomorrow line', async () => {
      bookingSpies.listByTrip.mockResolvedValue([
        bookingFixture({ id: 'book-1', startDate: '2027-04-20' }),
      ]);
      itinerarySpies.listItems.mockResolvedValue([
        itemFixture({
          bookingEvent: 'START' as never,
          bookingId: 'book-1',
          day: '2027-04-14',
          id: 'z',
          kind: 'BOOKING' as never,
          title: null,
        }),
      ]);

      const result = await setup.execute({ ...base, summary: true });

      expect(result.bookings).toHaveLength(1);
      expect(result.nextBooking).toMatchObject({
        bookingId: 'book-1',
        date: '2027-04-16',
        event: 'END',
      });
      expect(result.tomorrowFirst).toEqual({ name: 'Hotel Alfama Lisboa', startTime: null });
    });

    it('SHOULD give the first two days for a PLANNING trip, with the tomorrow line', async () => {
      const result = await setup.execute({ ...base, summary: true });

      expect(result.preview.map((day) => day.date)).toEqual(['2027-04-12', '2027-04-13']);
      expect(result.tomorrowFirst).toEqual({ name: 'Train', startTime: '09:00' });
      expect(result.dayCounts).toEqual({ '2027-04-13': 1, '2027-04-14': 1, '2027-04-20': 1 });
      expect(result.places.map((place) => place.id)).toEqual(['p-1']);
      expect(result.days).toEqual([]);
    });

    it('SHOULD give today and the next day for an IN_PROGRESS trip', async () => {
      tripSpies.findById.mockResolvedValue(tripFixture({ status: 'IN_PROGRESS' as never }));

      const result = await setup.execute({ ...base, summary: true });

      expect(result.preview.map((day) => day.date)).toEqual(['2027-04-13', '2027-04-14']);
    });

    it('SHOULD give no days for a DONE trip', async () => {
      tripSpies.findById.mockResolvedValue(tripFixture({ status: 'DONE' as never }));

      const result = await setup.execute({ ...base, summary: true });

      expect(result.preview).toEqual([]);
      expect(result.counts.items).toBe(3);
    });

    it('SHOULD have no tomorrow line when tomorrow has no items', async () => {
      const result = await setup.execute({ ...base, summary: true, today: '2027-04-15' });

      expect(result.tomorrowFirst).toBeNull();
    });
  });

  it('SHOULD answer 404 for an unreadable trip AND flag a read-only archived family', async () => {
    tripSpies.findById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toThrow(NotFoundException);

    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: 'FAMILY' as never, ownerId: 'fam-1' }),
    );

    await expect(
      setup.execute({ ...base, accessibleOwners: archivedFamily }),
    ).resolves.toMatchObject({
      canWrite: false,
    });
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
