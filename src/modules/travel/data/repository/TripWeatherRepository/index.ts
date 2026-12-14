import { Inject, Injectable } from '@nestjs/common';

import { Prisma, WeatherClimateNormal, WeatherForecast, WeatherGeocode } from '@db/client';
import { ITripWeatherDatasource } from '@travel/data/repository/datasource/ITripWeatherDatasource';
import {
  ClimateNormalDay,
  ClimateNormalsRow,
  ForecastRow,
  GeocodeRow,
  WeatherCity,
} from '@travel/domain/entity/TripWeatherEntity';
import {
  DestinationToResolve,
  ITripWeatherRepository,
  RecordWeatherCallInput,
  WeatherUsageState,
} from '@travel/domain/repository';

function json(value: unknown): Prisma.JsonValue {
  return value as Prisma.JsonValue;
}
function toForecast(row: WeatherForecast): ForecastRow {
  return {
    daily: row.daily as unknown as ForecastRow['daily'],
    fetchedAt: row.fetched_at,
    hourly: row.hourly as unknown as ForecastRow['hourly'],
    locationKey: row.location_key,
    timezone: row.timezone,
  };
}
function toGeocode(row: WeatherGeocode): GeocodeRow {
  return {
    fetchedAt: row.fetched_at,
    queryKey: row.query_key,
    results: row.results as unknown as WeatherCity[],
  };
}
function toNormals(row: WeatherClimateNormal): ClimateNormalsRow {
  return {
    days: row.days as unknown as ClimateNormalDay[],
    fetchedAt: row.fetched_at,
    fromYear: row.from_year,
    locationKey: row.location_key,
    toYear: row.to_year,
  };
}

// Spec 158 FR 20 (cleanup): normals whose range ended more than 2 years ago are deleted.
const NORMALS_KEEP_YEARS = 2;

@Injectable()
export class TripWeatherRepository implements ITripWeatherRepository {
  constructor(
    @Inject('ITripWeatherDatasource') private readonly datasource: ITripWeatherDatasource,
  ) {}

  async deleteOldWeather(now: Date): Promise<void> {
    await this.datasource.deleteOldWeather(now, now.getUTCFullYear() - NORMALS_KEEP_YEARS);
  }

  async findDestinations(ids: string[]): Promise<DestinationToResolve[]> {
    const rows = await this.datasource.findDestinations(ids);

    return rows.map((row) => ({
      countryCode: row.country_code,
      id: row.id,
      name: row.name,
      tripId: row.trip_id,
    }));
  }

  async findForecasts(keys: string[]): Promise<ForecastRow[]> {
    return (await this.datasource.findForecasts(keys)).map(toForecast);
  }

  async findGeocodes(keys: string[]): Promise<GeocodeRow[]> {
    return (await this.datasource.findGeocodes(keys)).map(toGeocode);
  }

  async findNormals(
    keys: string[],
    range: { from: number; to: number },
  ): Promise<ClimateNormalsRow[]> {
    return (await this.datasource.findNormals(keys, range.from, range.to)).map(toNormals);
  }

  async findUsage(day: string): Promise<WeatherUsageState> {
    return this.datasource.findUsage(day, day.slice(0, 7));
  }

  async recordCall(input: RecordWeatherCallInput): Promise<void> {
    await this.datasource.recordCall({ ...input, month: input.day.slice(0, 7) });
  }

  async saveForecast(row: ForecastRow): Promise<void> {
    await this.datasource.saveForecast({
      daily: json(row.daily),
      fetched_at: row.fetchedAt,
      hourly: json(row.hourly),
      location_key: row.locationKey,
      timezone: row.timezone,
    });
  }

  async saveGeocode(row: GeocodeRow): Promise<void> {
    await this.datasource.saveGeocode({
      fetched_at: row.fetchedAt,
      query_key: row.queryKey,
      results: json(row.results),
    });
  }

  async saveNormals(row: ClimateNormalsRow): Promise<void> {
    await this.datasource.saveNormals({
      days: json(row.days),
      fetched_at: row.fetchedAt,
      from_year: row.fromYear,
      location_key: row.locationKey,
      to_year: row.toYear,
    });
  }

  async setDestinationGeo(
    destinationId: string,
    input: Parameters<ITripWeatherRepository['setDestinationGeo']>[1],
    now: Date,
  ): Promise<void> {
    const { city } = input;

    await this.datasource.setDestinationGeo(
      destinationId,
      {
        elevation: city?.elevation ?? null,
        label: input.label,
        latitude: city?.latitude ?? null,
        longitude: city?.longitude ?? null,
        sourceId: city?.sourceId ?? null,
        status: input.status,
        timezone: city?.timezone ?? null,
      },
      now,
    );
  }
}
