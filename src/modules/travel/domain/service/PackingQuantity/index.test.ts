import { PackingQuantityMode } from '@travel/domain/enum';

import { effectiveQuantity, isQuantityValid, tripDays } from './index';

function perDay(quantity: number, quantityMax: null | number) {
  return { quantity, quantityMax, quantityMode: PackingQuantityMode.PER_DAY };
}

describe('PackingQuantity', () => {
  it('SHOULD count the days of the trip inclusive AND never below one', () => {
    expect(tripDays('2027-04-12', '2027-04-12')).toBe(1);
    expect(tripDays('2027-04-12', '2027-04-26')).toBe(15);
    expect(tripDays('2027-04-12', '2027-04-01')).toBe(1);
  });
  it('SHOULD return no quantity for NONE AND the fixed one for FIXED', () => {
    expect(
      effectiveQuantity(
        { quantity: null, quantityMax: null, quantityMode: PackingQuantityMode.NONE },
        5,
      ),
    ).toBeNull();
    expect(
      effectiveQuantity(
        { quantity: 15, quantityMax: null, quantityMode: PackingQuantityMode.FIXED },
        5,
      ),
    ).toBe(15);
  });
  it('SHOULD multiply per day, cap it and follow a date change', () => {
    expect(effectiveQuantity(perDay(1, 7), 15)).toBe(7);
    expect(effectiveQuantity(perDay(1, 7), 4)).toBe(4);
    expect(effectiveQuantity(perDay(2, null), 15)).toBe(30);
    expect(effectiveQuantity(perDay(1, 7), 1)).toBe(1);
  });
  it('SHOULD return none when the mode needs a quantity that is missing', () => {
    expect(effectiveQuantity({ ...perDay(1, null), quantity: null }, 3)).toBeNull();
  });
  it('SHOULD validate the quantity fields against the mode', () => {
    const none = { quantity: null, quantityMax: null, quantityMode: PackingQuantityMode.NONE };
    const fixed = { quantity: 5, quantityMax: null, quantityMode: PackingQuantityMode.FIXED };

    expect(isQuantityValid(none)).toBe(true);
    expect(isQuantityValid({ ...none, quantity: 1 })).toBe(false);
    expect(isQuantityValid(fixed)).toBe(true);
    expect(isQuantityValid({ ...fixed, quantity: 1000 })).toBe(false);
    expect(isQuantityValid({ ...fixed, quantityMax: 3 })).toBe(false);
    expect(isQuantityValid(perDay(20, 999))).toBe(true);
    expect(isQuantityValid(perDay(21, null))).toBe(false);
    expect(isQuantityValid(perDay(1, 1000))).toBe(false);
    expect(isQuantityValid({ ...fixed, quantity: null })).toBe(false);
  });
});
