import { countedValue, monthsLeftBetween, percentBpOf, perMonthOf } from './index';

describe('countedValue', () => {
  it('SHOULD count a negative value as 0', () => {
    expect(countedValue({ cap: null, rateMissing: false, value: -500 })).toBe(0);
  });

  it('SHOULD apply the cap (AC 5)', () => {
    expect(countedValue({ cap: 1000000, rateMissing: false, value: 1200000 })).toBe(1000000);
    expect(countedValue({ cap: 1000000, rateMissing: false, value: 400000 })).toBe(400000);
  });

  it('SHOULD count 0 WHEN the rate is missing', () => {
    expect(countedValue({ cap: null, rateMissing: true, value: 900 })).toBe(0);
  });
});

describe('monthsLeftBetween', () => {
  it('SHOULD include both months', () => {
    expect(monthsLeftBetween('2026-12', '2027-06')).toBe(7);
    expect(monthsLeftBetween('2026-12-03', '2027-06-30')).toBe(7);
  });

  it('SHOULD count across years', () => {
    expect(monthsLeftBetween('2026-12', '2027-12')).toBe(13);
    expect(monthsLeftBetween('2027-01', '2029-03')).toBe(27);
  });

  it('SHOULD never be below 1', () => {
    expect(monthsLeftBetween('2027-05', '2027-05')).toBe(1);
    expect(monthsLeftBetween('2027-08', '2027-05')).toBe(1);
  });
});

describe('perMonthOf', () => {
  it('SHOULD round UP to whole reais', () => {
    expect(perMonthOf(210000, 7)).toBe(30000);
    expect(perMonthOf(176000, 6)).toBe(29400);
    expect(perMonthOf(1800000, 13)).toBe(138500);
  });

  it('SHOULD be 0 WHEN nothing is left', () => {
    expect(perMonthOf(0, 5)).toBe(0);
    expect(perMonthOf(-10, 5)).toBe(0);
  });
});

describe('percentBpOf', () => {
  it('SHOULD return basis points', () => {
    expect(percentBpOf(150, 1000)).toBe(1500);
    expect(percentBpOf(1, 3)).toBe(3333);
  });

  it('SHOULD be 0 WHEN the target is not positive', () => {
    expect(percentBpOf(100, 0)).toBe(0);
  });
});
