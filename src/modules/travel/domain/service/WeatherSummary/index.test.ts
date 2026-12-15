import { ForecastHourRow, WeatherDay } from '@travel/domain/entity/TripWeatherEntity';
import { WeatherCondition, WeatherDayKind, WeatherPeriodKey } from '@travel/domain/enum';

import { periodsOf, rainChanceLabel, summarizeDays } from './index';

function forecast(
  date: string,
  max: number,
  min: number,
  rainChance: null | number,
  mm = 0,
): WeatherDay {
  return {
    apparentMax: null,
    condition: WeatherCondition.CLOUDY,
    date,
    destinationId: 'lis',
    kind: WeatherDayKind.FORECAST,
    max,
    min,
    periods: [],
    precipitationMm: mm,
    rainChance,
    sunrise: null,
    sunset: null,
    uvMax: null,
    windMaxKmh: null,
  };
}

describe('summarizeDays', () => {
  it('SHOULD give the min of mins, the max of maxes AND the rain days of the city', () => {
    const rows = summarizeDays([
      forecast('2027-02-10', 18, 11, 10),
      forecast('2027-02-11', 15, 10, 80),
      forecast('2027-02-12', 16, 9, 20, 3),
      {
        date: '2027-02-13',
        destinationId: 'lis',
        kind: WeatherDayKind.NONE,
        reason: 'NO_CITY',
      } as WeatherDay,
    ]);

    expect(rows).toEqual([
      {
        days: 3,
        destinationId: 'lis',
        kind: WeatherDayKind.FORECAST,
        max: 18,
        min: 9,
        rainDays: 2,
      },
    ]);
  });

  it('SHOULD be TYPICAL WHEN the city has no forecast day', () => {
    const typical: WeatherDay = {
      condition: WeatherCondition.CLOUDY,
      date: '2027-03-01',
      destinationId: 'por',
      forecastFrom: '2027-02-13',
      kind: WeatherDayKind.TYPICAL,
      max: 14,
      maxRange: [11, 18],
      min: 7,
      precipitationMm: 2,
      rainChance: 60,
      sunrise: null,
      sunset: null,
      windMaxKmh: 20,
      years: [2016, 2025],
    };

    expect(summarizeDays([typical])).toEqual([
      { days: 1, destinationId: 'por', kind: WeatherDayKind.TYPICAL, max: 14, min: 7, rainDays: 1 },
    ]);
  });
});

describe('rainChanceLabel', () => {
  it.each([
    [0, 'UNLIKELY'],
    [29, 'UNLIKELY'],
    [30, 'POSSIBLE'],
    [59, 'POSSIBLE'],
    [60, 'LIKELY'],
    [100, 'LIKELY'],
    [null, 'UNLIKELY'],
  ])('SHOULD label %s as %s', (pct, expected) => {
    expect(rainChanceLabel(pct)).toBe(expected);
  });
});

describe('periodsOf', () => {
  const hours: ForecastHourRow[] = Array.from({ length: 24 }, (_, hour) => ({
    rainChance: hour === 7 ? 60 : 10,
    temp: hour,
    time: `2027-02-12T${String(hour).padStart(2, '0')}:00`,
  }));

  it('SHOULD average the temperature AND take the max rain chance of each period', () => {
    expect(periodsOf(hours, '2027-02-12')).toEqual([
      { key: WeatherPeriodKey.MORNING, rainChance: 60, temp: 9 },
      { key: WeatherPeriodKey.AFTERNOON, rainChance: 10, temp: 15 },
      { key: WeatherPeriodKey.NIGHT, rainChance: 10, temp: 21 },
    ]);
  });

  it('SHOULD give null values WHEN the day has no hours', () => {
    expect(periodsOf([], '2027-02-12')).toEqual([
      { key: WeatherPeriodKey.MORNING, rainChance: null, temp: null },
      { key: WeatherPeriodKey.AFTERNOON, rainChance: null, temp: null },
      { key: WeatherPeriodKey.NIGHT, rainChance: null, temp: null },
    ]);
  });
});
