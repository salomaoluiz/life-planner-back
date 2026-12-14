import {
  ForecastDayRow,
  ForecastHourRow,
  HistoryDayRow,
  WeatherCity,
} from '@travel/domain/entity/TripWeatherEntity';

// Spec 158 FR 2: the travel module reaches the weather provider only through this port. Every method throws
// `WeatherUnavailableError` when the provider is off, gated (circuit open or daily cap) or fails.
export interface IWeatherProvider {
  getDailyHistory(
    latitude: number,
    longitude: number,
    from: string,
    to: string,
  ): Promise<HistoryDayRow[]>;
  getForecast(
    latitude: number,
    longitude: number,
  ): Promise<{ daily: ForecastDayRow[]; hourly: ForecastHourRow[]; timezone: string }>;
  searchCities(
    name: string,
    countryCode: string,
    count: number,
    language: 'en' | 'pt',
  ): Promise<WeatherCity[]>;
}
export type WeatherUnavailableReason = 'CIRCUIT_OPEN' | 'DAILY_LIMIT' | 'DISABLED' | 'FAILED';

export class WeatherUnavailableError extends Error {
  constructor(readonly reason: WeatherUnavailableReason) {
    super(`Weather provider unavailable: ${reason}`);
    this.name = 'WeatherUnavailableError';
  }
}
