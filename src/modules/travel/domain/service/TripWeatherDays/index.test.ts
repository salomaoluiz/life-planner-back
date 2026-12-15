import { TripStatus, WeatherCityMode } from '@travel/domain/enum';

import { cityFor, cityModeOf, dayKindOf, weatherDatesOf } from './index';

const lisbon = { id: 'lis' };
const porto = { id: 'por' };

describe('weatherDatesOf', () => {
  const trip = { endDate: '2027-02-24', startDate: '2027-02-10', status: TripStatus.PLANNING };

  it('SHOULD list every day of a future trip', () => {
    const { dates, truncated } = weatherDatesOf(trip, '2027-02-01');

    expect(dates[0]).toBe('2027-02-10');
    expect(dates).toHaveLength(15);
    expect(truncated).toBe(false);
  });

  it('SHOULD start today WHEN the trip already started AND skip the past', () => {
    expect(weatherDatesOf(trip, '2027-02-20').dates).toEqual([
      '2027-02-20',
      '2027-02-21',
      '2027-02-22',
      '2027-02-23',
      '2027-02-24',
    ]);
  });

  it.each([
    ['ended', { ...trip }, '2027-02-25'],
    ['DONE', { ...trip, status: TripStatus.DONE }, '2027-02-01'],
    ['CANCELLED', { ...trip, status: TripStatus.CANCELLED }, '2027-02-01'],
  ])('SHOULD return no days for a %s trip', (_label, input, today) => {
    expect(weatherDatesOf(input, today)).toEqual({ dates: [], truncated: false });
  });

  it('SHOULD cut at 90 days AND flag it', () => {
    const { dates, truncated } = weatherDatesOf(
      { endDate: '2027-08-01', startDate: '2027-03-01', status: TripStatus.PLANNING },
      '2027-02-01',
    );

    expect(dates).toHaveLength(90);
    expect(dates[89]).toBe('2027-05-29');
    expect(truncated).toBe(true);
  });
});

describe('dayKindOf', () => {
  it('SHOULD be FORECAST until today + 15, TYPICAL after AND PAST before today', () => {
    expect(dayKindOf('2027-02-16', '2027-02-01')).toBe('FORECAST');
    expect(dayKindOf('2027-02-17', '2027-02-01')).toBe('TYPICAL');
    expect(dayKindOf('2027-02-01', '2027-02-01')).toBe('FORECAST');
    expect(dayKindOf('2027-01-31', '2027-02-01')).toBe('PAST');
  });
});

describe('cityFor', () => {
  it('SHOULD prefer the city of the itinerary day', () => {
    const ctx = {
      destinations: [lisbon, porto],
      itineraryCities: new Map([['2027-02-12', 'por']]),
    };

    expect(cityFor('2027-02-12', ctx)).toBe('por');
    expect(cityFor('2027-02-13', ctx)).toBe('lis');
  });

  it('SHOULD use the only destination', () => {
    expect(cityFor('2027-02-12', { destinations: [lisbon], itineraryCities: new Map() })).toBe(
      'lis',
    );
  });

  it('SHOULD force the selected destination for every day', () => {
    const ctx = {
      destinations: [lisbon, porto],
      itineraryCities: new Map([['2027-02-12', 'lis']]),
      selectedId: 'por',
    };

    expect(cityFor('2027-02-12', ctx)).toBe('por');
  });

  it('SHOULD default to the first destination without itinerary cities', () => {
    expect(
      cityFor('2027-02-12', { destinations: [lisbon, porto], itineraryCities: new Map() }),
    ).toBe('lis');
  });
});

describe('cityModeOf', () => {
  it.each([
    [
      { destinations: [lisbon, porto], itineraryCities: new Map([['d', 'lis']]) },
      WeatherCityMode.ITINERARY,
    ],
    [{ destinations: [lisbon], itineraryCities: new Map() }, WeatherCityMode.SINGLE],
    [{ destinations: [lisbon, porto], itineraryCities: new Map() }, WeatherCityMode.DESTINATION],
    [
      {
        destinations: [lisbon, porto],
        itineraryCities: new Map([['d', 'lis']]),
        selectedId: 'por',
      },
      WeatherCityMode.DESTINATION,
    ],
  ])('SHOULD resolve the mode %#', (ctx, expected) => {
    expect(cityModeOf(ctx)).toBe(expected);
  });
});
