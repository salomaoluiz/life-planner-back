import { TripDestination, WeatherClimateNormal, WeatherForecast, WeatherGeocode } from '@db/client';

export interface GeoWrite {
  elevation: null | number;
  label: null | string;
  latitude: null | number;
  longitude: null | number;
  sourceId: null | number;
  status: TripDestination['geo_status'];
  timezone: null | string;
}
export type ITripWeatherDatasource = {
  deleteOldWeather(now: Date, minNormalsToYear: number): Promise<void>;
  findDestinations(ids: string[]): Promise<WeatherDestinationRow[]>;
  findForecasts(keys: string[]): Promise<WeatherForecast[]>;
  findGeocodes(keys: string[]): Promise<WeatherGeocode[]>;
  findNormals(keys: string[], fromYear: number, toYear: number): Promise<WeatherClimateNormal[]>;
  findUsage(day: string, month: string): Promise<WeatherUsageRow>;
  recordCall(input: RecordCallRow): Promise<void>;
  saveForecast(row: WeatherForecast): Promise<void>;
  saveGeocode(row: WeatherGeocode): Promise<void>;
  saveNormals(row: WeatherClimateNormal): Promise<void>;
  setDestinationGeo(destinationId: string, geo: GeoWrite, now: Date): Promise<void>;
};
export interface RecordCallRow {
  at: Date;
  circuitMinutes: number;
  day: string;
  errorCode?: string;
  month: string;
}
export interface WeatherDestinationRow {
  country_code: string;
  id: string;
  name: string;
  trip_id: string;
}
export interface WeatherUsageRow {
  callsToday: number;
  circuitOpenUntil: Date | null;
}
