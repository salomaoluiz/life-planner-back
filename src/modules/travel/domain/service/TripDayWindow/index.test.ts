import { TripDayReason, TripStatus } from '@travel/domain/enum';

import { dayWindowOf, tripDaysOf } from './index';

const trip = { endDate: '2027-04-26', startDate: '2027-04-12', status: TripStatus.IN_PROGRESS };

describe('dayWindowOf', () => {
  it('SHOULD give the day number, the days left and the total on day 3 of 15', () => {
    expect(dayWindowOf(trip, '2027-04-14')).toEqual({
      available: true,
      dayNumber: 3,
      daysLeft: 13,
      totalDays: 15,
    });
  });

  it('SHOULD count the first and the last day', () => {
    expect(dayWindowOf(trip, '2027-04-12')).toMatchObject({ dayNumber: 1, daysLeft: 15 });
    expect(dayWindowOf(trip, '2027-04-26')).toMatchObject({ dayNumber: 15, daysLeft: 1 });
  });

  it('SHOULD refuse a trip that is not in progress', () => {
    expect(dayWindowOf({ ...trip, status: TripStatus.PLANNING }, '2027-04-14')).toEqual({
      available: false,
      reason: TripDayReason.NOT_IN_PROGRESS,
    });
  });

  it('SHOULD refuse a day before the start and after the end', () => {
    expect(dayWindowOf(trip, '2027-04-11')).toEqual({
      available: false,
      reason: TripDayReason.BEFORE_START,
    });
    expect(dayWindowOf(trip, '2027-04-27')).toEqual({
      available: false,
      reason: TripDayReason.AFTER_END,
    });
  });
});

describe('tripDaysOf', () => {
  it('SHOULD count a one-day trip as 1', () => {
    expect(tripDaysOf('2027-04-12', '2027-04-12')).toBe(1);
  });
});
