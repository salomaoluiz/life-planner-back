import axios from 'axios';
import { Agent } from 'https';

import {
  OPEN_METEO_CONNECT_ATTEMPT_MS,
  OPEN_METEO_HISTORY_TIMEOUT_MS,
  OPEN_METEO_TIMEOUT_MS,
  OpenMeteo,
} from './index';
import { forecastResponse, geocodeResponse, historyResponse } from './index.mocks';
import { WeatherProviderError } from './types';

jest.mock('axios');

const getSpy = jest.mocked(axios.get);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('OpenMeteo.searchCities', () => {
  it('SHOULD ask the country, count and language AND map the cities', async () => {
    getSpy.mockResolvedValue(geocodeResponse);

    const cities = await new OpenMeteo().searchCities('Lisboa', 'PT', 5, 'pt');

    expect(cities).toEqual([
      {
        admin1: 'Lisboa',
        country: 'Portugal',
        countryCode: 'PT',
        elevation: 2,
        latitude: 38.71667,
        longitude: -9.13333,
        name: 'Lisboa',
        population: 517802,
        sourceId: 2267057,
        timezone: 'Europe/Lisbon',
      },
    ]);
    expect(getSpy).toHaveBeenCalledWith(
      expect.stringContaining('geocoding-api.open-meteo.com/v1/search'),
      expect.objectContaining({
        params: { count: 5, countryCode: 'PT', format: 'json', language: 'pt', name: 'Lisboa' },
        timeout: OPEN_METEO_TIMEOUT_MS,
      }),
    );
  });

  it('SHOULD return an empty list WHEN the provider has no results', async () => {
    getSpy.mockResolvedValue({ data: {} });

    expect(await new OpenMeteo().searchCities('Nowhere', 'PT', 5, 'en')).toEqual([]);
  });

  it('SHOULD throw WeatherProviderError WHEN the call fails', async () => {
    getSpy.mockRejectedValue(new Error('timeout of 5000ms exceeded'));

    await expect(new OpenMeteo().searchCities('Lisboa', 'PT', 5, 'en')).rejects.toBeInstanceOf(
      WeatherProviderError,
    );
  });
});

describe('OpenMeteo.getForecast', () => {
  it('SHOULD request 16 days with the daily and hourly variables AND map the payload', async () => {
    getSpy.mockResolvedValue(forecastResponse);

    const forecast = await new OpenMeteo().getForecast(38.72, -9.14);

    expect(forecast.timezone).toBe('Europe/Lisbon');
    expect(forecast.daily[0]).toEqual({
      apparentMax: 13,
      code: 63,
      date: '2027-02-12',
      max: 15,
      min: 10.2,
      precipitation: 4.2,
      rainChance: 80,
      sunrise: '2027-02-12T07:31',
      sunset: '2027-02-12T18:12',
      uvMax: 2,
      windMax: 28,
    });
    expect(forecast.hourly).toEqual([
      { rainChance: 60, temp: 11, time: '2027-02-12T09:00' },
      { rainChance: null, temp: 12, time: '2027-02-12T10:00' },
    ]);
    const params = getSpy.mock.calls[0][1]?.params as Record<string, unknown>;

    expect(params).toMatchObject({
      forecast_days: 16,
      precipitation_unit: 'mm',
      temperature_unit: 'celsius',
      timezone: 'auto',
      wind_speed_unit: 'kmh',
    });
    expect(String(params.daily)).toContain('uv_index_max');
    expect(String(params.hourly)).toBe('temperature_2m,precipitation_probability');
  });

  it('SHOULD throw WeatherProviderError WHEN the answer has no daily data', async () => {
    getSpy.mockResolvedValue({ data: {} });

    await expect(new OpenMeteo().getForecast(1, 2)).rejects.toBeInstanceOf(WeatherProviderError);
  });
});

describe('OpenMeteo.getDailyHistory', () => {
  it('SHOULD read the archive between the dates AND map the days', async () => {
    getSpy.mockResolvedValue(historyResponse);

    const days = await new OpenMeteo().getDailyHistory(1, 2, '2020-01-01', '2020-12-31');

    expect(days[0]).toMatchObject({ code: 3, date: '2020-02-12', max: 16, min: 9, windMax: 20 });
    expect(getSpy).toHaveBeenCalledWith(
      expect.stringContaining('archive-api.open-meteo.com/v1/archive'),
      expect.objectContaining({
        params: expect.objectContaining({ end_date: '2020-12-31', start_date: '2020-01-01' }),
      }),
    );
  });

  it('SHOULD split a long range in parts of 2 years, read them in parallel AND join the days in order', async () => {
    getSpy.mockImplementation(async (_url, config) => {
      const params = config?.params as { end_date: string; start_date: string };
      const year = params.start_date.slice(0, 4);

      return {
        data: {
          daily: {
            ...historyResponse.data.daily,
            time: [`${year}-02-12`],
          },
        },
      };
    });

    const days = await new OpenMeteo().getDailyHistory(1, 2, '2016-01-01', '2025-12-31');

    expect(getSpy).toHaveBeenCalledTimes(5);
    expect(
      getSpy.mock.calls.map((call) => (call[1]?.params as { start_date: string }).start_date),
    ).toEqual(['2016-01-01', '2018-01-01', '2020-01-01', '2022-01-01', '2024-01-01']);
    expect(
      getSpy.mock.calls.map((call) => (call[1]?.params as { end_date: string }).end_date),
    ).toEqual(['2017-12-31', '2019-12-31', '2021-12-31', '2023-12-31', '2025-12-31']);
    expect(days.map((day) => day.date)).toEqual([
      '2016-02-12',
      '2018-02-12',
      '2020-02-12',
      '2022-02-12',
      '2024-02-12',
    ]);
  });

  it('SHOULD fail WHEN one of the parts fails', async () => {
    getSpy.mockResolvedValueOnce(historyResponse).mockRejectedValue(new Error('timeout'));

    await expect(
      new OpenMeteo().getDailyHistory(1, 2, '2016-01-01', '2025-12-31'),
    ).rejects.toBeInstanceOf(WeatherProviderError);
  });

  it('SHOULD give the connection attempts 3 s (the Node default of 250 ms aborts every call to a far server)', async () => {
    getSpy.mockResolvedValue(geocodeResponse);

    await new OpenMeteo().searchCities('Lisboa', 'PT', 5, 'pt');

    const agent = getSpy.mock.calls[0][1]?.httpsAgent as Agent;

    expect(agent).toBeInstanceOf(Agent);
    expect(agent.options).toMatchObject({
      autoSelectFamily: true,
      autoSelectFamilyAttemptTimeout: OPEN_METEO_CONNECT_ATTEMPT_MS,
    });
    expect(OPEN_METEO_CONNECT_ATTEMPT_MS).toBe(3000);
  });

  it('SHOULD give the archive 15 s (it answers slowly) AND the other calls 5 s', async () => {
    getSpy.mockResolvedValue(historyResponse);
    await new OpenMeteo().getDailyHistory(1, 2, '2024-01-01', '2025-12-31');

    expect(getSpy.mock.calls[0][1]?.timeout).toBe(OPEN_METEO_HISTORY_TIMEOUT_MS);
    expect(OPEN_METEO_HISTORY_TIMEOUT_MS).toBe(15000);

    getSpy.mockResolvedValue(forecastResponse);
    await new OpenMeteo().getForecast(1, 2);

    expect(getSpy.mock.calls[1][1]?.timeout).toBe(OPEN_METEO_TIMEOUT_MS);
  });
});
