import {
  TripDestinationGeoStatus,
  WeatherCityMode,
  WeatherCondition,
  WeatherDayKind,
  WeatherNoneReason,
  WeatherPeriodKey,
} from '@travel/domain/enum';

// Spec 158: the weather provider answers as the domain reads them (units °C, mm, km/h; dates and times are local to the
// place). The port `IWeatherProvider` returns these, so a second provider can be added without touching use cases.
export interface ForecastDayRow {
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
export interface ForecastHourRow {
  rainChance: null | number;
  temp: null | number;
  time: string;
}
export interface ForecastRow {
  daily: ForecastDayRow[];
  fetchedAt: Date;
  hourly: ForecastHourRow[];
  locationKey: string;
  timezone: string;
}
export interface HistoryDayRow {
  code: null | number;
  date: string;
  max: null | number;
  min: null | number;
  precipitation: null | number;
  sunrise: null | string;
  sunset: null | string;
  windMax: null | number;
}
export interface WeatherCity {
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
// One entry of the 366 of a location: `key` is `MM-DD` (29 Feb copies 28 Feb).
export interface ClimateNormalDay {
  condition: WeatherCondition;
  key: string;
  max: number;
  maxRange: [number, number];
  min: number;
  precipitationMm: number;
  rainChance: number;
  sunrise: null | string;
  sunset: null | string;
  windMaxKmh: number;
}
export interface ClimateNormalsRow {
  days: ClimateNormalDay[];
  fetchedAt: Date;
  fromYear: number;
  locationKey: string;
  toYear: number;
}
export interface GeocodeRow {
  fetchedAt: Date;
  queryKey: string;
  results: WeatherCity[];
}
export interface TripWeather {
  cityMode: WeatherCityMode;
  // Why the provider could not answer (a refused or failed call), when it happened in this read.
  days: WeatherDay[];
  destinations: {
    countryCode: string;
    geoLabel: null | string;
    geoStatus: TripDestinationGeoStatus;
    id: string;
    name: string;
  }[];
  error?: 'CIRCUIT_OPEN' | 'DAILY_LIMIT' | 'DISABLED' | 'FAILED';
  fetchedAt: Date | null;
  stale: boolean;
  summaries: WeatherSummaryRow[];
  truncated: boolean;
  unavailable: boolean;
}
export type WeatherDay =
  | {
      apparentMax: null | number;
      condition: WeatherCondition;
      date: string;
      destinationId: string;
      kind: WeatherDayKind.FORECAST;
      max: number;
      min: number;
      periods: WeatherPeriod[];
      precipitationMm: null | number;
      rainChance: null | number;
      sunrise: null | string;
      sunset: null | string;
      uvMax: null | number;
      windMaxKmh: null | number;
    }
  | {
      condition: WeatherCondition;
      date: string;
      destinationId: string;
      forecastFrom: string;
      kind: WeatherDayKind.TYPICAL;
      max: number;
      maxRange: [number, number];
      min: number;
      precipitationMm: number;
      rainChance: number;
      sunrise: null | string;
      sunset: null | string;
      windMaxKmh: number;
      years: [number, number];
    }
  | {
      date: string;
      destinationId: null | string;
      kind: WeatherDayKind.NONE;
      reason: WeatherNoneReason;
    };
export interface WeatherDestination {
  countryCode: string;
  geo: null | WeatherGeo;
  geoStatus: TripDestinationGeoStatus;
  id: string;
  name: string;
}
export interface WeatherGeo {
  elevation: null | number;
  label: string;
  latitude: number;
  longitude: number;
  sourceId: number;
  timezone: string;
}
export interface WeatherPeriod {
  key: WeatherPeriodKey;
  rainChance: null | number;
  temp: null | number;
}
export interface WeatherSummaryRow {
  days: number;
  destinationId: string;
  kind: WeatherDayKind.FORECAST | WeatherDayKind.TYPICAL;
  max: number;
  min: number;
  rainDays: number;
}
