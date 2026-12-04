import { computeValue, difference, effectiveRate, isValidFxRate } from './index';

describe('LocalAmount', () => {
  it('computeValue rounds half up in BRL cents (spec 145: EUR 38.50 at 6.1234 = R$ 235.75)', () => {
    expect(computeValue(3850, '6.1234', 'EUR')).toBe(23575);
  });

  it('computeValue rounds exact halves up', () => {
    expect(computeValue(1, '0.5', 'EUR')).toBe(1);
    expect(computeValue(1, '0.4', 'EUR')).toBe(0);
  });

  it('computeValue treats JPY and CLP as zero-decimal currencies', () => {
    expect(computeValue(1500, '0.0350', 'JPY')).toBe(5250);
  });

  it.each([
    ['6.1234', true],
    ['0.000001', true],
    ['100000', true],
    ['100000.000001', false],
    ['0', false],
    ['1.1234567', false],
    ['-1', false],
    ['abc', false],
  ])('isValidFxRate(%s) is %s', (rate, expected) => {
    expect(isValidFxRate(rate)).toBe(expected);
  });

  it('effectiveRate is BRL per unit of the original currency', () => {
    expect(effectiveRate(24810, 3850, 'EUR')).toBe('6.444156');
  });

  it('difference reports cents and percent', () => {
    expect(difference(23575, 24810)).toEqual({ cents: 1235, percent: 5.24 });
  });
});
