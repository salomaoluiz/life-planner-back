import { TripEstimateMode } from '@travel/domain/enum';

import { halfUpDivide, tripEstimate, whenSortKey } from './index';

describe('halfUpDivide', () => {
  it('SHOULD round half up with integer arithmetic AND return 0 for a non-positive divisor', () => {
    expect(halfUpDivide(5, 2)).toBe(3);
    expect(halfUpDivide(3, 2)).toBe(2);
    expect(halfUpDivide(7, 3)).toBe(2);
    expect(halfUpDivide(8, 3)).toBe(3);
    expect(halfUpDivide(1, 0)).toBe(0);
    expect(halfUpDivide(1, -1)).toBe(0);
  });
});

describe('tripEstimate', () => {
  it('SHOULD derive a PER_PERSON estimate (FR 9,000 x 3 travelers with 10 days)', () => {
    expect(
      tripEstimate({
        amount: 900_000,
        durationDays: 10,
        mode: TripEstimateMode.PER_PERSON,
        travelerCount: 3,
      }),
    ).toEqual({
      amount: 900_000,
      mode: TripEstimateMode.PER_PERSON,
      perDay: 270_000,
      perPerson: 900_000,
      total: 2_700_000,
    });
  });

  it('SHOULD follow the traveler count AND omit perDay without a duration', () => {
    expect(
      tripEstimate({
        amount: 900_000,
        mode: TripEstimateMode.PER_PERSON,
        travelerCount: 2,
      }),
    ).toEqual({
      amount: 900_000,
      mode: TripEstimateMode.PER_PERSON,
      perPerson: 900_000,
      total: 1_800_000,
    });
  });

  it('SHOULD derive a TOTAL estimate with half-up per person AND per day', () => {
    expect(
      tripEstimate({
        amount: 3_800_000,
        durationDays: 15,
        mode: TripEstimateMode.TOTAL,
        travelerCount: 4,
      }),
    ).toEqual({
      amount: 3_800_000,
      mode: TripEstimateMode.TOTAL,
      perDay: 253_333,
      perPerson: 950_000,
      total: 3_800_000,
    });
    expect(
      tripEstimate({
        amount: 1_000,
        durationDays: 3,
        mode: TripEstimateMode.TOTAL,
        travelerCount: 0,
      }),
    ).toEqual({
      amount: 1_000,
      mode: TripEstimateMode.TOTAL,
      perDay: 333,
      perPerson: 1_000,
      total: 1_000,
    });
  });

  it('SHOULD return null when the estimate is not set', () => {
    expect(
      tripEstimate({ amount: null, mode: TripEstimateMode.TOTAL, travelerCount: 2 }),
    ).toBeNull();
    expect(tripEstimate({ amount: 100, mode: null, travelerCount: 2 })).toBeNull();
  });
});

describe('whenSortKey', () => {
  it('SHOULD sort a year alone after the months of that year AND return null without a year', () => {
    expect(whenSortKey(2027, null)).toBe(202713);
    expect(whenSortKey(2028, 1)).toBe(202801);
    expect(whenSortKey(2028, 4)).toBe(202804);
    expect(whenSortKey(null, null)).toBeNull();
  });
});
