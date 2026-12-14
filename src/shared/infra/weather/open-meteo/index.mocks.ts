import { EnvService } from '@shared/infra/env/env.service';

function envWith(overrides: Partial<Record<string, unknown>> = {}) {
  return { weatherProvider: 'open-meteo', ...overrides } as unknown as EnvService;
}

const geocodeResponse = {
  data: {
    results: [
      {
        admin1: 'Lisboa',
        country: 'Portugal',
        country_code: 'PT',
        elevation: 2,
        id: 2267057,
        latitude: 38.71667,
        longitude: -9.13333,
        name: 'Lisboa',
        population: 517802,
        timezone: 'Europe/Lisbon',
      },
    ],
  },
};
const forecastResponse = {
  data: {
    daily: {
      apparent_temperature_max: [13],
      precipitation_probability_max: [80],
      precipitation_sum: [4.2],
      sunrise: ['2027-02-12T07:31'],
      sunset: ['2027-02-12T18:12'],
      temperature_2m_max: [15],
      temperature_2m_min: [10.2],
      time: ['2027-02-12'],
      uv_index_max: [2],
      weather_code: [63],
      wind_speed_10m_max: [28],
    },
    hourly: {
      precipitation_probability: [60, null],
      temperature_2m: [11, 12],
      time: ['2027-02-12T09:00', '2027-02-12T10:00'],
    },
    timezone: 'Europe/Lisbon',
  },
};
const historyResponse = {
  data: {
    daily: {
      precipitation_sum: [0.2],
      sunrise: ['2020-02-12T07:31'],
      sunset: ['2020-02-12T18:12'],
      temperature_2m_max: [16],
      temperature_2m_min: [9],
      time: ['2020-02-12'],
      weather_code: [3],
      wind_speed_10m_max: [20],
    },
  },
};

export { envWith, forecastResponse, geocodeResponse, historyResponse };
