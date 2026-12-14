import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

import { plannedReminders, summaryEvents } from './index';

const base = {
  endDate: null,
  endTime: null,
  kind: TripBookingKind.FLIGHT,
  startDate: '2027-02-10',
  startTime: '20:10',
  status: TripBookingStatus.CONFIRMED,
};

describe('plannedReminders', () => {
  it('SHOULD plan 24 h and 3 h for a flight departure', () => {
    expect(plannedReminders(base).map((item) => item.offsetKey)).toEqual([
      'FLIGHT_24H',
      'FLIGHT_3H',
    ]);
  });

  it('SHOULD plan check-in and check-out of a lodging only with a time', () => {
    const lodging = {
      ...base,
      endDate: '2027-02-15',
      endTime: '11:00',
      kind: TripBookingKind.LODGING,
      startTime: null,
    };

    expect(plannedReminders(lodging).map((item) => item.offsetKey)).toEqual(['CHECKOUT_1H']);
  });

  it('SHOULD plan nothing for a booking to book, insurance or other', () => {
    expect(plannedReminders({ ...base, status: TripBookingStatus.TO_BOOK })).toEqual([]);
    expect(plannedReminders({ ...base, kind: TripBookingKind.INSURANCE })).toEqual([]);
    expect(plannedReminders({ ...base, kind: TripBookingKind.OTHER })).toEqual([]);
  });

  it('SHOULD plan pickup and return of a car rental', () => {
    const car = {
      ...base,
      endDate: '2027-02-16',
      endTime: '09:00',
      kind: TripBookingKind.CAR_RENTAL,
    };

    expect(plannedReminders(car).map((item) => item.offsetKey)).toEqual([
      'CAR_PICKUP_2H',
      'CAR_RETURN_2H',
    ]);
  });
});

describe('summaryEvents', () => {
  it('SHOULD list a flight the day before and the day itself', () => {
    expect(summaryEvents(base, '2027-02-09')).toHaveLength(1);
    expect(summaryEvents(base, '2027-02-10')).toHaveLength(1);
    expect(summaryEvents(base, '2027-02-08')).toHaveLength(0);
  });

  it('SHOULD list a lodging check-in only on the day', () => {
    const lodging = { ...base, kind: TripBookingKind.LODGING };

    expect(summaryEvents(lodging, '2027-02-09')).toHaveLength(0);
    expect(summaryEvents(lodging, '2027-02-10')).toHaveLength(1);
  });

  it('SHOULD skip an arrival and a cancelled booking', () => {
    const flight = { ...base, endDate: '2027-02-11', endTime: '06:00' };

    expect(summaryEvents(flight, '2027-02-11')).toHaveLength(0);
    expect(summaryEvents({ ...base, status: TripBookingStatus.CANCELLED }, '2027-02-10')).toEqual(
      [],
    );
  });
});
