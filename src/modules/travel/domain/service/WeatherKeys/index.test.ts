import { geocodeKey, localDateIn, locationKey, normalsRange } from './index';

describe('locationKey', () => {
  it('SHOULD round the coordinates to 2 decimals', () => {
    expect(locationKey(-38.7234, -9.1399)).toBe('-38.72,-9.14');
    expect(locationKey(38.715, 9)).toBe('38.72,9.00');
  });
});

describe('geocodeKey', () => {
  it('SHOULD lowercase, trim and remove accents', () => {
    expect(geocodeKey('  São Paulo ', 'BR', 'pt')).toBe('sao paulo|BR|pt');
    expect(geocodeKey('Zürich', 'CH', 'en')).toBe('zurich|CH|en');
  });
});

describe('normalsRange', () => {
  it('SHOULD be the last 10 complete years', () => {
    expect(normalsRange(new Date('2026-06-10T12:00:00Z'))).toEqual({ from: 2016, to: 2025 });
    expect(normalsRange(new Date('2027-01-02T12:00:00Z'))).toEqual({ from: 2017, to: 2026 });
  });
});

describe('localDateIn', () => {
  it('SHOULD read the date in the time zone of the place', () => {
    const now = new Date('2027-02-01T01:30:00Z');

    expect(localDateIn(now, 'America/Sao_Paulo')).toBe('2027-01-31');
    expect(localDateIn(now, 'Europe/Lisbon')).toBe('2027-02-01');
    expect(localDateIn(now, 'Pacific/Auckland')).toBe('2027-02-01');
  });
});
