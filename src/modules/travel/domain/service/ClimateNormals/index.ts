import { ClimateNormalDay, HistoryDayRow } from '@travel/domain/entity/TripWeatherEntity';
import { WeatherCondition } from '@travel/domain/enum';
import { conditionFromWmo } from '@travel/domain/service/WeatherCondition';

const WINDOW_DAYS = 3;
const RAIN_MM = 1;
const REFERENCE_YEAR = 2001;

// 29 February folds into 28 February (spec 158 FR 14).
export function normalsKeyOf(date: string): string {
  const key = date.slice(5, 10);

  return key === '02-29' ? '02-28' : key;
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
function clock(value: null | string): null | string {
  return value && value.length >= 16 ? value.slice(11, 16) : null;
}
function mostFrequent(codes: (null | number)[]): WeatherCondition {
  const counts = new Map<WeatherCondition, number>();

  for (const code of codes) {
    if (code !== null) {
      const condition = conditionFromWmo(code);

      counts.set(condition, (counts.get(condition) ?? 0) + 1);
    }
  }

  let best: WeatherCondition = WeatherCondition.CLOUDY;
  let bestCount = 0;

  for (const [condition, count] of counts) {
    if (count > bestCount) {
      best = condition;
      bestCount = count;
    }
  }

  return best;
}
function neighbours(key: string): string[] {
  const [month, day] = key.split('-').map(Number);

  return Array.from({ length: WINDOW_DAYS * 2 + 1 }, (_, index) =>
    new Date(Date.UTC(REFERENCE_YEAR, month - 1, day + index - WINDOW_DAYS))
      .toISOString()
      .slice(5, 10),
  );
}
function numbers(values: (null | number)[]): number[] {
  return values.filter((value): value is number => value !== null);
}

// Spec 158 FR 14: for each day of the year, the daily history of the window ±3 days over the whole range (70 samples for
// 10 years). Returns 366 entries (29 February copies 28 February), or fewer when the history has gaps.
export function buildClimateNormals(
  history: HistoryDayRow[],
  range: { from: number; to: number },
): ClimateNormalDay[] {
  const byKey = new Map<string, HistoryDayRow[]>();

  for (const row of history) {
    const year = Number(row.date.slice(0, 4));

    if (year < range.from || year > range.to) {
      continue;
    }

    const key = normalsKeyOf(row.date);

    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }

  const entries: ClimateNormalDay[] = [];

  for (let offset = 0; offset < 365; offset += 1) {
    const key = new Date(Date.UTC(REFERENCE_YEAR, 0, 1 + offset)).toISOString().slice(5, 10);
    const samples = neighbours(key).flatMap((neighbour) => byKey.get(neighbour) ?? []);
    const maxes = numbers(samples.map((sample) => sample.max));
    const mins = numbers(samples.map((sample) => sample.min));

    if (maxes.length === 0 || mins.length === 0) {
      continue;
    }

    const rain = numbers(samples.map((sample) => sample.precipitation));
    const winds = numbers(samples.map((sample) => sample.windMax));
    const latest = (byKey.get(key) ?? []).reduce<HistoryDayRow | null>(
      (best, row) => (best === null || row.date > best.date ? row : best),
      null,
    );

    entries.push({
      condition: mostFrequent(samples.map((sample) => sample.code)),
      key,
      max: Math.round(average(maxes)),
      maxRange: [Math.min(...maxes), Math.max(...maxes)],
      min: Math.round(average(mins)),
      precipitationMm: rain.length ? Math.round(average(rain) * 10) / 10 : 0,
      rainChance: rain.length
        ? Math.round((rain.filter((value) => value >= RAIN_MM).length / rain.length) * 100)
        : 0,
      sunrise: clock(latest?.sunrise ?? null),
      sunset: clock(latest?.sunset ?? null),
      windMaxKmh: winds.length ? Math.round(average(winds)) : 0,
    });
  }

  const feb28 = entries.find((entry) => entry.key === '02-28');

  if (feb28) {
    entries.splice(entries.indexOf(feb28) + 1, 0, { ...feb28, key: '02-29' });
  }

  return entries;
}
