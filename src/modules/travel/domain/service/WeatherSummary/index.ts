import {
  ForecastHourRow,
  WeatherDay,
  WeatherPeriod,
  WeatherSummaryRow,
} from '@travel/domain/entity/TripWeatherEntity';
import { WeatherDayKind, WeatherPeriodKey } from '@travel/domain/enum';

const RAIN_CHANCE = 50;
const RAIN_MM = 2;

export type RainChanceLabel = 'LIKELY' | 'POSSIBLE' | 'UNLIKELY';

function isRainy(day: WeatherDay): boolean {
  if (day.kind === WeatherDayKind.FORECAST) {
    return (day.rainChance ?? 0) >= RAIN_CHANCE || (day.precipitationMm ?? 0) >= RAIN_MM;
  }

  return day.kind === WeatherDayKind.TYPICAL && day.rainChance >= RAIN_CHANCE;
}

// Spec 158 FR 17 and 21: per destination, the min of the mins and the max of the maxes of the days of its best kind
// (the forecast days when there are any, else the typical ones), and how many of them rain.
export function summarizeDays(days: WeatherDay[]): WeatherSummaryRow[] {
  const groups = new Map<string, WeatherDay[]>();

  for (const day of days) {
    if (day.kind !== WeatherDayKind.NONE) {
      groups.set(day.destinationId, [...(groups.get(day.destinationId) ?? []), day]);
    }
  }

  return [...groups].map(([destinationId, group]) => {
    const kind = group.some((day) => day.kind === WeatherDayKind.FORECAST)
      ? WeatherDayKind.FORECAST
      : WeatherDayKind.TYPICAL;
    const chosen = group.filter((day) => day.kind === kind);

    return {
      days: chosen.length,
      destinationId,
      kind,
      max: Math.max(...chosen.map((day) => (day.kind === WeatherDayKind.NONE ? 0 : day.max))),
      min: Math.min(...chosen.map((day) => (day.kind === WeatherDayKind.NONE ? 0 : day.min))),
      rainDays: chosen.filter(isRainy).length,
    };
  });
}

// FR 27: "rain unlikely|possible|likely" for the eve summary (< 30 / 30–59 / ≥ 60 %).
export function rainChanceLabel(percent: null | number): RainChanceLabel {
  if (percent === null || percent < 30) {
    return 'UNLIKELY';
  }

  return percent < 60 ? 'POSSIBLE' : 'LIKELY';
}

const PERIODS: [WeatherPeriodKey, number, number][] = [
  [WeatherPeriodKey.MORNING, 6, 11],
  [WeatherPeriodKey.AFTERNOON, 12, 17],
  [WeatherPeriodKey.NIGHT, 18, 23],
];

// FR 13: morning 06:00–11:59, afternoon 12:00–17:59 and night 18:00–23:59 of a day, in the local time of the place.
export function periodsOf(hourly: ForecastHourRow[], date: string): WeatherPeriod[] {
  const hours = hourly.filter((hour) => hour.time.startsWith(date));

  return PERIODS.map(([key, from, to]) => {
    const inPeriod = hours.filter((hour) => {
      const value = Number(hour.time.slice(11, 13));

      return value >= from && value <= to;
    });
    const temps = inPeriod.flatMap((hour) => (hour.temp === null ? [] : [hour.temp]));
    const chances = inPeriod.flatMap((hour) => (hour.rainChance === null ? [] : [hour.rainChance]));

    return {
      key,
      rainChance: chances.length ? Math.max(...chances) : null,
      temp: temps.length
        ? Math.round(temps.reduce((sum, value) => sum + value, 0) / temps.length)
        : null,
    };
  });
}
