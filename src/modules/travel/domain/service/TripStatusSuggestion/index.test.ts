import { TripStatus } from '@travel/domain/enum';

import { suggestTripStatus } from './index';

const trip = { endDate: '2027-04-26', startDate: '2027-04-12' };

describe('suggestTripStatus', () => {
  it('SHOULD suggest IN_PROGRESS for a PLANNING trip between its dates (inclusive)', () => {
    for (const today of ['2027-04-12', '2027-04-20', '2027-04-26']) {
      expect(suggestTripStatus({ ...trip, status: TripStatus.PLANNING, today })).toBe(
        TripStatus.IN_PROGRESS,
      );
    }
  });

  it('SHOULD suggest DONE for a PLANNING or IN_PROGRESS trip after its end', () => {
    for (const status of [TripStatus.PLANNING, TripStatus.IN_PROGRESS]) {
      expect(suggestTripStatus({ ...trip, status, today: '2027-04-27' })).toBe(TripStatus.DONE);
    }
  });

  it('SHOULD suggest nothing before the start, for IN_PROGRESS inside the dates, DONE, CANCELLED or IDEA', () => {
    expect(
      suggestTripStatus({ ...trip, status: TripStatus.PLANNING, today: '2027-04-11' }),
    ).toBeUndefined();
    expect(
      suggestTripStatus({ ...trip, status: TripStatus.IN_PROGRESS, today: '2027-04-01' }),
    ).toBeUndefined();
    expect(
      suggestTripStatus({ ...trip, status: TripStatus.IN_PROGRESS, today: '2027-04-26' }),
    ).toBeUndefined();

    for (const status of [TripStatus.DONE, TripStatus.CANCELLED, TripStatus.IDEA]) {
      expect(suggestTripStatus({ ...trip, status, today: '2027-05-30' })).toBeUndefined();
    }
  });
});
