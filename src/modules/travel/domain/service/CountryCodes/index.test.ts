import { countryCodeCount, isCountryCode } from './index';

describe('CountryCodes', () => {
  it('SHOULD accept the ISO codes of the destinations AND refuse unknown or lower case codes', () => {
    expect(isCountryCode('BR')).toBe(true);
    expect(isCountryCode('PT')).toBe(true);
    expect(isCountryCode('ZZ')).toBe(false);
    expect(isCountryCode('br')).toBe(false);
    expect(isCountryCode('')).toBe(false);
  });

  it('SHOULD hold the 249 officially assigned codes', () => {
    expect(countryCodeCount()).toBe(249);
  });
});
