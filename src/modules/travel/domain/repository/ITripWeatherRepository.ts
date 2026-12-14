import {
  ClimateNormalsRow,
  ForecastRow,
  GeocodeRow,
  WeatherCity,
} from '@travel/domain/entity/TripWeatherEntity';
import { TripDestinationGeoStatus } from '@travel/domain/enum';

export interface DestinationToResolve {
  countryCode: string;
  id: string;
  name: string;
  tripId: string;
}
export interface RecordWeatherCallInput {
  at: Date;
  circuitMinutes: number;
  // São Paulo calendar day of the call.
  day: string;
  errorCode?: string;
}
export interface WeatherUsageState {
  callsToday: number;
  circuitOpenUntil: Date | null;
}

// Spec 158: the global weather cache (no owner) and the weather location of the destinations.
export interface ITripWeatherRepository {
  deleteOldWeather(now: Date): Promise<void>;
  findDestinations(ids: string[]): Promise<DestinationToResolve[]>;
  findForecasts(keys: string[]): Promise<ForecastRow[]>;
  findGeocodes(keys: string[]): Promise<GeocodeRow[]>;
  findNormals(keys: string[], range: { from: number; to: number }): Promise<ClimateNormalsRow[]>;
  findUsage(day: string): Promise<WeatherUsageState>;
  recordCall(input: RecordWeatherCallInput): Promise<void>;
  saveForecast(row: ForecastRow): Promise<void>;
  saveGeocode(row: GeocodeRow): Promise<void>;
  saveNormals(row: ClimateNormalsRow): Promise<void>;
  setDestinationGeo(
    destinationId: string,
    input: { city: null | WeatherCity; label: null | string; status: TripDestinationGeoStatus },
    now: Date,
  ): Promise<void>;
}
