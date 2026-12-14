import { HistoryDayRow } from '@travel/domain/entity/TripWeatherEntity';
import { WeatherCondition } from '@travel/domain/enum';

import { buildClimateNormals, normalsKeyOf } from './index';

function day(date: string, overrides: Partial<HistoryDayRow> = {}): HistoryDayRow {
  return {
    code: 3,
    date,
    max: 14,
    min: 7,
    precipitation: 0,
    sunrise: `${date}T07:38`,
    sunset: `${date}T18:20`,
    windMax: 20,
    ...overrides,
  };
}
function history(years: number[], overrides: (year: number, md: string) => Partial<HistoryDayRow>) {
  const rows: HistoryDayRow[] = [];

  for (const year of years) {
    for (let d = 0; d < 366; d += 1) {
      const date = new Date(Date.UTC(year, 0, 1 + d));

      if (date.getUTCFullYear() !== year) {
        continue;
      }

      const iso = date.toISOString().slice(0, 10);

      rows.push(day(iso, overrides(year, iso.slice(5))));
    }
  }

  return rows;
}

describe('normalsKeyOf', () => {
  it('SHOULD fold 29 February into 28 February', () => {
    expect(normalsKeyOf('2024-02-29')).toBe('02-28');
    expect(normalsKeyOf('2027-02-21')).toBe('02-21');
  });
});

describe('buildClimateNormals', () => {
  const years = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];

  it('SHOULD return 366 entries AND copy 28 February to 29 February', () => {
    const normals = buildClimateNormals(
      history(years, () => ({})),
      { from: 2016, to: 2025 },
    );

    expect(normals).toHaveLength(366);
    expect(normals.find((entry) => entry.key === '02-29')).toEqual({
      ...normals.find((entry) => entry.key === '02-28'),
      key: '02-29',
    });
  });

  it('SHOULD average max and min, give the range, the rain share and the most frequent condition', () => {
    const rows = history(years, (year, md) =>
      md === '02-21'
        ? {
            code: year % 2 === 0 ? 63 : 3,
            max: year - 2005,
            min: 5,
            precipitation: year % 2 === 0 ? 4 : 0,
          }
        : {},
    );
    const entry = buildClimateNormals(rows, { from: 2016, to: 2025 }).find(
      (e) => e.key === '02-21',
    );

    // Only the 10 samples of the 21st differ: 63 days rain (5 of 10), the other 60 samples are dry and cloudy.
    expect(entry).toMatchObject({
      condition: WeatherCondition.CLOUDY,
      key: '02-21',
      maxRange: [11, 20],
    });
    // (60 * 14 + (11 + ... + 20)) / 70 = (840 + 155) / 70 = 14.2 → 14
    expect(entry?.max).toBe(14);
    expect(entry?.rainChance).toBe(Math.round((5 / 70) * 100));
    expect(entry?.sunrise).toBe('07:38');
  });

  it('SHOULD use the sunrise and sunset of the latest year', () => {
    const rows = history(years, (year) => ({
      sunrise: `${year}-02-21T0${year === 2025 ? 6 : 7}:00`,
    }));
    const entry = buildClimateNormals(rows, { from: 2016, to: 2025 }).find(
      (e) => e.key === '02-21',
    );

    expect(entry?.sunrise).toBe('06:00');
  });

  it('SHOULD wrap the window around the new year', () => {
    const rows = history(years, (_year, md) => (md === '12-30' ? { max: 30 } : {}));
    const jan1 = buildClimateNormals(rows, { from: 2016, to: 2025 }).find((e) => e.key === '01-01');

    expect(jan1?.maxRange[1]).toBe(30);
  });
});
