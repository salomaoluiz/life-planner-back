import { isCostCurrencyAllowed, isMapsUrlValid, normalizeOptional, visitRefused } from './index';

describe('isMapsUrlValid', () => {
  it.each([
    'https://www.google.com/maps/place/Livraria+Lello/@41.14,-8.61',
    'https://google.com/maps?q=x',
    'https://maps.google.com/?q=x',
    'https://maps.google.com.br/?q=x',
    'https://goo.gl/maps/abc',
    'https://maps.app.goo.gl/abc',
  ])('SHOULD accept %s', (url) => {
    expect(isMapsUrlValid(url)).toBe(true);
  });

  it.each([
    'http://www.google.com/maps/x',
    'https://example.com/maps',
    'https://www.google.com/search?q=maps',
    'https://goo.gl/abc',
    'not a url',
    `https://maps.app.goo.gl/${'a'.repeat(2100)}`,
  ])('SHOULD refuse %s', (url) => {
    expect(isMapsUrlValid(url)).toBe(false);
  });
});

describe('PlaceRules', () => {
  it('SHOULD allow BRL or the trip currency only', () => {
    expect(isCostCurrencyAllowed({ amount: 1, currency: 'BRL' }, null)).toBe(true);
    expect(isCostCurrencyAllowed({ amount: 1, currency: 'EUR' }, 'EUR')).toBe(true);
    expect(isCostCurrencyAllowed({ amount: 1, currency: 'EUR' }, null)).toBe(false);
    expect(isCostCurrencyAllowed({ amount: 1, currency: 'USD' }, 'EUR')).toBe(false);
  });

  it('SHOULD trim optional text AND turn empty into null', () => {
    expect(normalizeOptional('  hi ')).toBe('hi');
    expect(normalizeOptional('   ')).toBeNull();
    expect(normalizeOptional(undefined)).toBeNull();
    expect(normalizeOptional(null)).toBeNull();
  });

  it('SHOULD refuse rating or recommend without a visit date', () => {
    expect(visitRefused({ rating: 4 })).toBe(true);
    expect(visitRefused({ recommend: false })).toBe(true);
    expect(visitRefused({ rating: 4, visitedOn: '2027-04-14' })).toBe(false);
    expect(visitRefused({})).toBe(false);
  });
});
