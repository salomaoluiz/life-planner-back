// Spec 158 FR 1: what the travel module reads of the weather provider. Units are °C, mm and km/h; dates and times are
// local to the place (the provider's `timezone=auto`).
export interface ForecastDay {
  apparentMax: null | number;
  code: null | number;
  date: string;
  max: null | number;
  min: null | number;
  precipitation: null | number;
  rainChance: null | number;
  sunrise: null | string;
  sunset: null | string;
  uvMax: null | number;
  windMax: null | number;
}
export interface ForecastHour {
  rainChance: null | number;
  // `YYYY-MM-DDTHH:mm`, local time of the place.
  temp: null | number;
  time: string;
}
export interface ForecastPayload {
  daily: ForecastDay[];
  hourly: ForecastHour[];
  timezone: string;
}
export interface GeoCity {
  admin1: null | string;
  country: string;
  countryCode: string;
  elevation: null | number;
  latitude: number;
  longitude: number;
  name: string;
  population: null | number;
  sourceId: number;
  timezone: string;
}
export type GeoLanguage = 'en' | 'pt';
export interface HistoryDay {
  code: null | number;
  date: string;
  max: null | number;
  min: null | number;
  precipitation: null | number;
  sunrise: null | string;
  sunset: null | string;
  windMax: null | number;
}
export interface IOpenMeteo {
  // Up to 10 years of daily history, inclusive dates `YYYY-MM-DD`.
  getDailyHistory(
    latitude: number,
    longitude: number,
    from: string,
    to: string,
  ): Promise<HistoryDay[]>;
  getForecast(latitude: number, longitude: number): Promise<ForecastPayload>;
  searchCities(
    name: string,
    countryCode: string,
    count: number,
    language: GeoLanguage,
  ): Promise<GeoCity[]>;
}

export class WeatherProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeatherProviderError';
  }
}
