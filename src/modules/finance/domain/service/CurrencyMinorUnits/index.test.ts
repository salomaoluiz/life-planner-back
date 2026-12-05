import { fromMinorUnits, minorUnitDigits, minorUnitFactor, toMinorUnits } from './index';

describe('CurrencyMinorUnits', () => {
  it.each(['BRL', 'USD', 'EUR', 'GBP', 'CHF'])('uses 2 digits for %s', (currency) => {
    expect(minorUnitDigits(currency)).toBe(2);
    expect(minorUnitFactor(currency)).toBe(100);
  });

  it.each(['JPY', 'CLP'])('uses 0 digits for %s', (currency) => {
    expect(minorUnitDigits(currency)).toBe(0);
    expect(minorUnitFactor(currency)).toBe(1);
  });

  it('converts to and from minor units', () => {
    expect(toMinorUnits(38.5, 'EUR')).toBe(3850);
    expect(toMinorUnits(1500, 'JPY')).toBe(1500);
    expect(fromMinorUnits(3850, 'EUR')).toBe(38.5);
    expect(fromMinorUnits(1500, 'JPY')).toBe(1500);
  });
});
