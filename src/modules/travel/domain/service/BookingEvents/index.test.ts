import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';
import {
  bookingEvents,
  isOutsideTrip,
  itineraryEvents,
  nextBookingEvent,
} from '@travel/domain/service/BookingEvents';

const base = {
  endDate: null,
  endTime: null,
  kind: TripBookingKind.FLIGHT,
  startDate: '2027-04-14',
  startTime: '08:10',
};

describe('BookingEvents', () => {
  it('gives START only for a same-day flight and START+END when it lands another day', () => {
    expect(bookingEvents({ ...base, endDate: '2027-04-14' })).toHaveLength(1);
    expect(bookingEvents({ ...base, endDate: '2027-04-15', endTime: '06:00' })).toHaveLength(2);
  });

  it('gives check-in and check-out for lodging and nothing for insurance', () => {
    const lodging = bookingEvents({
      ...base,
      endDate: '2027-04-17',
      endTime: '11:00',
      kind: TripBookingKind.LODGING,
    });

    expect(lodging.map((event) => event.label)).toEqual(['CHECK_IN', 'CHECK_OUT']);
    expect(bookingEvents({ ...base, kind: TripBookingKind.INSURANCE })).toEqual([]);
  });

  it('keeps only events inside the trip and none when cancelled', () => {
    const lodging = {
      ...base,
      endDate: '2027-04-17',
      kind: TripBookingKind.LODGING,
      status: TripBookingStatus.CONFIRMED,
    };

    expect(itineraryEvents(lodging, '2027-04-15', '2027-04-30')).toHaveLength(1);
    expect(
      itineraryEvents(
        { ...lodging, status: TripBookingStatus.CANCELLED },
        '2027-04-01',
        '2027-04-30',
      ),
    ).toEqual([]);
  });

  it('is outside the trip only when no part overlaps it', () => {
    expect(
      isOutsideTrip({ endDate: '2027-04-13', startDate: '2027-04-10' }, '2027-04-14', '2027-04-20'),
    ).toBe(true);
    expect(
      isOutsideTrip({ endDate: '2027-04-15', startDate: '2027-04-10' }, '2027-04-14', '2027-04-20'),
    ).toBe(false);
  });

  it('finds the next booking event after today, skipping cancelled ones', () => {
    const next = nextBookingEvent(
      [
        { ...base, id: 'a', startDate: '2027-04-16', status: TripBookingStatus.CANCELLED },
        { ...base, id: 'b', startDate: '2027-04-17', status: TripBookingStatus.CONFIRMED },
        { ...base, id: 'c', startDate: '2027-04-15', status: TripBookingStatus.CONFIRMED },
      ],
      '2027-04-14',
    );

    expect(next?.bookingId).toBe('c');
  });
});
