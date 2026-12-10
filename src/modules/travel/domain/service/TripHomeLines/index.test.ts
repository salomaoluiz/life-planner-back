import { buildHomeLines, TripHomeLineKind } from './index';

const empty = {
  budget: null,
  leftToPay: 0,
  mustCount: 0,
  placesCount: 0,
  plannedDays: 11,
  toBook: 0,
  totalDays: 11,
};

describe('buildHomeLines', () => {
  it('SHOULD return every line in order when each has something', () => {
    expect(
      buildHomeLines({
        budget: { total: 1800000, usedBp: 3500 },
        leftToPay: 124000,
        mustCount: 4,
        placesCount: 12,
        plannedDays: 5,
        toBook: 2,
        totalDays: 11,
      }),
    ).toEqual([
      { kind: TripHomeLineKind.BOOKINGS, leftToPay: 124000, toBook: 2 },
      { kind: TripHomeLineKind.BUDGET, total: 1800000, usedBp: 3500 },
      { kind: TripHomeLineKind.ITINERARY, plannedDays: 5, totalDays: 11 },
      { count: 12, kind: TripHomeLineKind.PLACES, mustCount: 4 },
    ]);
  });
  it('SHOULD omit bookings, itinerary and places with nothing and keep the budget prompt', () => {
    expect(buildHomeLines(empty)).toEqual([{ kind: TripHomeLineKind.BUDGET, total: null }]);
  });
  it('SHOULD show bookings with only an amount left to pay', () => {
    expect(buildHomeLines({ ...empty, leftToPay: 500 })[0]).toEqual({
      kind: TripHomeLineKind.BOOKINGS,
      leftToPay: 500,
      toBook: 0,
    });
  });
});
