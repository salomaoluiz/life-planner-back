import { Injectable } from '@nestjs/common';

import { ForecastPayload, GeoCity, HistoryDay, IOpenMeteo } from './types';

const FAKE_TIMEZONE = 'Europe/Lisbon';
const FAKE_SANTIAGOS = [
  ['Santiago', 'Región Metropolitana', 570],
  ['Santiago de Chile (Puente Alto)', 'Región Metropolitana', 700],
  ['Santiago', 'Coquimbo', 40],
  ['Santiago de Tierra Amarilla', 'Atacama', 490],
] as const;
const NOT_FOUND = new Set(['vila do bispo']);

function addDays(date: string, days: number): string {
  const moment = new Date(`${date}T00:00:00Z`);

  moment.setUTCDate(moment.getUTCDate() + days);

  return moment.toISOString().slice(0, 10);
}
function hash(value: string): number {
  let result = 7;

  for (const char of value) {
    result = (result * 31 + char.charCodeAt(0)) % 100003;
  }

  return result;
}

// Spec 158 FR 2: deterministic provider for tests, E2E and local development without network
// (`WEATHER_PROVIDER=fake`). Values only depend on the coordinates and the date.
@Injectable()
export class FakeOpenMeteo implements IOpenMeteo {
  async getDailyHistory(
    latitude: number,
    longitude: number,
    from: string,
    to: string,
  ): Promise<HistoryDay[]> {
    const days: HistoryDay[] = [];

    for (let date = from; date <= to; date = addDays(date, 1)) {
      const seed = hash(`${latitude.toFixed(2)},${longitude.toFixed(2)},${date}`);
      const max = 12 + (seed % 14);

      days.push({
        code: [0, 2, 3, 61, 63][seed % 5],
        date,
        max,
        min: max - 5 - (seed % 3),
        precipitation: (seed % 7) / 2,
        sunrise: `${date}T07:30`,
        sunset: `${date}T18:10`,
        windMax: 10 + (seed % 20),
      });
    }

    return days;
  }

  async getForecast(latitude: number, longitude: number): Promise<ForecastPayload> {
    const today = new Date().toISOString().slice(0, 10);
    const history = await this.getDailyHistory(latitude, longitude, today, addDays(today, 15));
    const hourly = history.flatMap((day) =>
      Array.from({ length: 24 }, (_, hour) => ({
        rainChance: (hash(`${day.date}${hour}`) % 10) * 10,
        temp:
          (day.min ?? 0) +
          Math.round(((day.max ?? 0) - (day.min ?? 0)) * Math.sin((hour / 24) * Math.PI)),
        time: `${day.date}T${String(hour).padStart(2, '0')}:00`,
      })),
    );

    return {
      daily: history.map((day) => ({
        apparentMax: (day.max ?? 0) - 2,
        code: day.code,
        date: day.date,
        max: day.max,
        min: day.min,
        precipitation: day.precipitation,
        rainChance: ((day.precipitation ?? 0) * 20) % 100,
        sunrise: day.sunrise,
        sunset: day.sunset,
        uvMax: 3,
        windMax: day.windMax,
      })),
      hourly,
      timezone: FAKE_TIMEZONE,
    };
  }

  async searchCities(name: string, countryCode: string, count: number): Promise<GeoCity[]> {
    const key = name.trim().toLowerCase();

    if (NOT_FOUND.has(key)) {
      return [];
    }

    const base = hash(`${key}|${countryCode}`);
    const cities: GeoCity[] =
      key === 'santiago' && countryCode === 'CL'
        ? FAKE_SANTIAGOS.map(([cityName, region, elevation], index) => ({
            admin1: region,
            country: 'Chile',
            countryCode,
            elevation,
            latitude: -33.45 + index * 0.01,
            longitude: -70.66,
            name: cityName,
            population: 1000000 - index * 1000,
            sourceId: 3000000 + index,
            timezone: 'America/Santiago',
          }))
        : [
            {
              admin1: name.trim(),
              country: countryCode,
              countryCode,
              elevation: base % 500,
              latitude: 38 + (base % 100) / 100,
              longitude: -9 - (base % 100) / 100,
              name: name.trim(),
              population: 500000,
              sourceId: 1000000 + base,
              timezone: FAKE_TIMEZONE,
            },
          ];

    return cities.slice(0, count);
  }
}
