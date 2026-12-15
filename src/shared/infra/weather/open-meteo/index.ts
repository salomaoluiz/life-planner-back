import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { Agent } from 'https';

import {
  ForecastDay,
  ForecastHour,
  ForecastPayload,
  GeoCity,
  GeoLanguage,
  HistoryDay,
  IOpenMeteo,
  WeatherProviderError,
} from './types';

export * from './types';

export const OPEN_METEO_TIMEOUT_MS = 5000;
// The archive (climate history) is slow and uneven; it is read once per place and year, so it may take longer.
export const OPEN_METEO_HISTORY_TIMEOUT_MS = 15_000;
// Node gives each connection attempt 250 ms by default; the provider is far from some servers (a TCP connect takes about
// 300 ms) and every call then failed with ETIMEDOUT before connecting. The 5 s timeout of the call still applies.
export const OPEN_METEO_CONNECT_ATTEMPT_MS = 3000;

const HTTPS_AGENT = new Agent({
  autoSelectFamily: true,
  autoSelectFamilyAttemptTimeout: OPEN_METEO_CONNECT_ATTEMPT_MS,
});

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';

const UNITS = { precipitation_unit: 'mm', temperature_unit: 'celsius', wind_speed_unit: 'kmh' };
const FORECAST_DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'uv_index_max',
  'sunrise',
  'sunset',
].join(',');
const HISTORY_DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'wind_speed_10m_max',
  'sunrise',
  'sunset',
].join(',');

const HISTORY_CHUNK_YEARS = 2;

// `YYYY-MM-DD` ranges of at most HISTORY_CHUNK_YEARS calendar years that cover [from, to].
type Column = (null | number | string)[] | undefined;
interface DailyResponse {
  daily?: Record<string, Column>;
  hourly?: Record<string, Column>;
  timezone?: string;
}
interface GeocodeResponse {
  results?: {
    admin1?: string;
    country?: string;
    country_code?: string;
    elevation?: number;
    id: number;
    latitude: number;
    longitude: number;
    name: string;
    population?: number;
    timezone?: string;
  }[];
}

function historyRanges(from: string, to: string): { from: string; to: string }[] {
  const ranges: { from: string; to: string }[] = [];
  const lastYear = Number(to.slice(0, 4));

  for (let year = Number(from.slice(0, 4)); year <= lastYear; year += HISTORY_CHUNK_YEARS) {
    const start = year === Number(from.slice(0, 4)) ? from : `${year}-01-01`;
    const endYear = year + HISTORY_CHUNK_YEARS - 1;

    ranges.push({ from: start, to: endYear >= lastYear ? to : `${endYear}-12-31` });
  }

  return ranges;
}
function num(column: Column, index: number): null | number {
  const value = column?.[index];

  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function text(column: Column, index: number): null | string {
  const value = column?.[index];

  return typeof value === 'string' && value !== '' ? value : null;
}

// Spec 158 FR 1: Open-Meteo (geocoding, forecast and archive APIs), read only, 5 s timeout, no API key. Every failure is
// a `WeatherProviderError`; the travel module's gate counts the call and runs the circuit.
@Injectable()
export class OpenMeteo implements IOpenMeteo {
  // The archive answers 10 years in 6 s or more for some cities (over the 5 s timeout), so the range is read in parts of
  // HISTORY_CHUNK_YEARS years, in parallel, each one inside the timeout.
  async getDailyHistory(
    latitude: number,
    longitude: number,
    from: string,
    to: string,
  ): Promise<HistoryDay[]> {
    const parts = await Promise.all(
      historyRanges(from, to).map(async (range) =>
        this.readHistory(latitude, longitude, range.from, range.to),
      ),
    );

    return parts.flat();
  }

  async getForecast(latitude: number, longitude: number): Promise<ForecastPayload> {
    const data = await this.read<DailyResponse>(FORECAST_URL, {
      daily: FORECAST_DAILY,
      forecast_days: 16,
      hourly: 'temperature_2m,precipitation_probability',
      latitude,
      longitude,
      timezone: 'auto',
      ...UNITS,
    });
    const daily = data.daily;

    if (!daily?.time || !data.timezone) {
      throw new WeatherProviderError('Open-Meteo forecast answered without daily data');
    }

    const days: ForecastDay[] = daily.time.map((date, index) => ({
      apparentMax: num(daily.apparent_temperature_max, index),
      code: num(daily.weather_code, index),
      date: String(date),
      max: num(daily.temperature_2m_max, index),
      min: num(daily.temperature_2m_min, index),
      precipitation: num(daily.precipitation_sum, index),
      rainChance: num(daily.precipitation_probability_max, index),
      sunrise: text(daily.sunrise, index),
      sunset: text(daily.sunset, index),
      uvMax: num(daily.uv_index_max, index),
      windMax: num(daily.wind_speed_10m_max, index),
    }));
    const hourly: ForecastHour[] = (data.hourly?.time ?? []).map((time, index) => ({
      rainChance: num(data.hourly?.precipitation_probability, index),
      temp: num(data.hourly?.temperature_2m, index),
      time: String(time),
    }));

    return { daily: days, hourly, timezone: data.timezone };
  }

  private async read<T>(
    url: string,
    params: Record<string, number | string>,
    timeout = OPEN_METEO_TIMEOUT_MS,
  ): Promise<T> {
    try {
      const response = await axios.get<T>(url, {
        httpsAgent: HTTPS_AGENT,
        params,
        timeout,
      });

      return response.data;
    } catch (error) {
      throw new WeatherProviderError(
        error instanceof Error ? error.message : 'Open-Meteo request failed',
      );
    }
  }

  private async readHistory(
    latitude: number,
    longitude: number,
    from: string,
    to: string,
  ): Promise<HistoryDay[]> {
    const data = await this.read<DailyResponse>(
      ARCHIVE_URL,
      {
        daily: HISTORY_DAILY,
        end_date: to,
        latitude,
        longitude,
        start_date: from,
        timezone: 'auto',
        ...UNITS,
      },
      OPEN_METEO_HISTORY_TIMEOUT_MS,
    );
    const daily = data.daily;

    if (!daily?.time) {
      throw new WeatherProviderError('Open-Meteo archive answered without daily data');
    }

    return daily.time.map((date, index) => ({
      code: num(daily.weather_code, index),
      date: String(date),
      max: num(daily.temperature_2m_max, index),
      min: num(daily.temperature_2m_min, index),
      precipitation: num(daily.precipitation_sum, index),
      sunrise: text(daily.sunrise, index),
      sunset: text(daily.sunset, index),
      windMax: num(daily.wind_speed_10m_max, index),
    }));
  }

  async searchCities(
    name: string,
    countryCode: string,
    count: number,
    language: GeoLanguage,
  ): Promise<GeoCity[]> {
    const data = await this.read<GeocodeResponse>(GEOCODING_URL, {
      count,
      countryCode,
      format: 'json',
      language,
      name,
    });

    return (data.results ?? [])
      .filter((city) => typeof city.timezone === 'string')
      .map((city) => ({
        admin1: city.admin1 ?? null,
        country: city.country ?? '',
        countryCode: city.country_code ?? countryCode,
        elevation: city.elevation ?? null,
        latitude: city.latitude,
        longitude: city.longitude,
        name: city.name,
        population: city.population ?? null,
        sourceId: city.id,
        timezone: city.timezone as string,
      }));
  }
}
