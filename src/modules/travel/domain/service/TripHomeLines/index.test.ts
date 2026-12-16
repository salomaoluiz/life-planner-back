import { buildHomeLines, TripHomeLineKind } from './index';

const doneAll = { done: 3, late: 0, nextDue: null, total: 3 };
const empty = {
  budget: null,
  checklist: doneAll,
  leftToPay: 0,
  mustCount: 0,
  placesCount: 0,
  plannedDays: 11,
  toBook: 0,
  totalDays: 11,
};

describe('buildHomeLines', () => {
  it('SHOULD put the savings line right after the checklist AND drop it within the cap of four (spec 161)', () => {
    const savings = { percentBp: 4133, perMonth: 80000, state: 'ON_TRACK' as const };
    const open = { done: 1, late: 0, nextDue: null, total: 3 };
    const lines = buildHomeLines({ ...empty, checklist: open, plannedDays: 5, savings, toBook: 1 });

    expect(lines.map((line) => line.kind)).toEqual(['CHECKLIST', 'SAVINGS', 'BOOKINGS', 'BUDGET']);
    expect(lines[1]).toEqual({ kind: TripHomeLineKind.SAVINGS, ...savings });
    expect(
      buildHomeLines({ ...empty, savings: null }).some((line) => line.kind === 'SAVINGS'),
    ).toBe(false);
  });

  it('SHOULD put the currency line right after savings, within the cap, AND hide it without a rate or nothing left (spec 162)', () => {
    const savings = { percentBp: 4133, perMonth: 80000, state: 'ON_TRACK' as const };
    const currency = { currency: 'USD', left: 60000, todayRate: '5.710000' };
    const open = { done: 1, late: 0, nextDue: null, total: 3 };
    const lines = buildHomeLines({ ...empty, checklist: open, currency, savings, toBook: 1 });

    expect(lines.map((line) => line.kind)).toEqual([
      'CHECKLIST',
      'SAVINGS',
      'CURRENCY',
      'BOOKINGS',
    ]);
    expect(lines[2]).toEqual({ kind: TripHomeLineKind.CURRENCY, ...currency });
    for (const hidden of [{ ...currency, todayRate: null }, { ...currency, left: 0 }, null]) {
      expect(
        buildHomeLines({ ...empty, currency: hidden }).some(
          (line) => line.kind === TripHomeLineKind.CURRENCY,
        ),
      ).toBe(false);
    }
  });

  it('SHOULD add the stored weather line after the budget AND leave it out WITHOUT data (spec 158)', () => {
    const weather = { cities: 2, destinationId: 'lis', max: 18, min: 15, rainDays: 2 };
    const lines = buildHomeLines({ ...empty, plannedDays: 5, weather });

    expect(lines[1]).toEqual({ kind: TripHomeLineKind.WEATHER, ...weather });
    expect(lines.map((line) => line.kind)).toEqual(['BUDGET', 'WEATHER', 'ITINERARY']);
    expect(
      buildHomeLines({ ...empty, weather: null }).some((line) => line.kind === 'WEATHER'),
    ).toBe(false);
    expect(buildHomeLines(empty).some((line) => line.kind === 'WEATHER')).toBe(false);
  });

  it('SHOULD return every line in order when each has something', () => {
    expect(
      buildHomeLines({
        budget: { total: 1800000, usedBp: 3500 },
        checklist: doneAll,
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
  it('SHOULD put the checklist first with its counts and cap the card at four lines', () => {
    const lines = buildHomeLines({
      ...empty,
      budget: { total: 100, usedBp: 10 },
      checklist: { done: 5, late: 2, nextDue: '2026-12-12', total: 12 },
      leftToPay: 500,
      mustCount: 1,
      placesCount: 3,
      plannedDays: 1,
      toBook: 1,
    });

    expect(lines).toHaveLength(4);
    expect(lines[0]).toEqual({
      done: 5,
      kind: TripHomeLineKind.CHECKLIST,
      late: 2,
      nextDue: '2026-12-12',
      total: 12,
    });
    expect(lines.map((line) => line.kind)).not.toContain(TripHomeLineKind.PLACES);
  });
  it('SHOULD ask to create the checklist when it has no item and omit it when all is done', () => {
    expect(
      buildHomeLines({ ...empty, checklist: { done: 0, late: 0, nextDue: null, total: 0 } })[0],
    ).toEqual({ kind: TripHomeLineKind.CHECKLIST, total: 0 });
    expect(buildHomeLines(empty).map((line) => line.kind)).not.toContain(
      TripHomeLineKind.CHECKLIST,
    );
  });
});
