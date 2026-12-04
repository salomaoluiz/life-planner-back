import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';

describe('Currency', () => {
  it('lists the supported currencies (spec 145 adds GBP, ARS, CLP, UYU, MXN, CAD, CHF and JPY)', () => {
    expect([...SUPPORTED_CURRENCIES]).toEqual([
      'BRL',
      'USD',
      'EUR',
      'GBP',
      'ARS',
      'CLP',
      'UYU',
      'MXN',
      'CAD',
      'CHF',
      'JPY',
    ]);
  });

  it('defaults to BRL', () => {
    expect(DEFAULT_CURRENCY).toBe('BRL');
  });
});
