import { Injectable } from '@nestjs/common';

import { Prisma, WeatherClimateNormal, WeatherForecast, WeatherGeocode } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  GeoWrite,
  ITripWeatherDatasource,
  RecordCallRow,
  WeatherDestinationRow,
  WeatherUsageRow,
} from '@travel/data/repository/datasource/ITripWeatherDatasource';

const PROVIDER = 'OPEN_METEO';
const FAILURES_TO_OPEN = 3;
const FORECAST_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function dayOf(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

// Spec 158: global weather cache without owner. The usage counter and the circuit are the `market_data_usage` row of the
// provider (spec 132 semantics); the daily cap counts in `weather_call_days`.
@Injectable()
export class TripWeatherDatasource implements ITripWeatherDatasource {
  constructor(private readonly db: Database) {}

  async deleteOldWeather(now: Date, minNormalsToYear: number): Promise<void> {
    await this.db.client.weatherForecast.deleteMany({
      where: { fetched_at: { lt: new Date(now.getTime() - FORECAST_KEEP_MS) } },
    });
    await this.db.client.weatherClimateNormal.deleteMany({
      where: { to_year: { lt: minNormalsToYear } },
    });
  }

  async findDestinations(ids: string[]): Promise<WeatherDestinationRow[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.db.client.tripDestination.findMany({
      select: { country_code: true, id: true, name: true, trip_id: true },
      where: { id: { in: ids } },
    });
  }

  async findForecasts(keys: string[]): Promise<WeatherForecast[]> {
    if (keys.length === 0) {
      return [];
    }

    return this.db.client.weatherForecast.findMany({ where: { location_key: { in: keys } } });
  }

  async findGeocodes(keys: string[]): Promise<WeatherGeocode[]> {
    if (keys.length === 0) {
      return [];
    }

    return this.db.client.weatherGeocode.findMany({ where: { query_key: { in: keys } } });
  }

  async findNormals(
    keys: string[],
    fromYear: number,
    toYear: number,
  ): Promise<WeatherClimateNormal[]> {
    if (keys.length === 0) {
      return [];
    }

    return this.db.client.weatherClimateNormal.findMany({
      where: { from_year: fromYear, location_key: { in: keys }, to_year: toYear },
    });
  }

  async findUsage(day: string, month: string): Promise<WeatherUsageRow> {
    const [usage, calls] = await Promise.all([
      this.db.client.marketDataUsage.findUnique({
        where: { provider_month: { month, provider: PROVIDER } },
      }),
      this.db.client.weatherCallDay.findUnique({ where: { day: dayOf(day) } }),
    ]);

    return { callsToday: calls?.calls ?? 0, circuitOpenUntil: usage?.circuit_open_until ?? null };
  }

  // One statement per table and call, outside any business transaction. The circuit opens on the third consecutive failure
  // and a success closes it (same rule as the market data gate of spec 132).
  async recordCall(input: RecordCallRow): Promise<void> {
    const ok = input.errorCode === undefined;
    const openUntil = new Date(input.at.getTime() + input.circuitMinutes * 60_000);

    await this.db.client.$executeRaw(Prisma.sql`
      INSERT INTO market_data_usage
        (provider, month, calls, consecutive_failures, last_success_at, last_error_at, last_error, circuit_open_until)
      VALUES (
        ${PROVIDER}, ${input.month}, 1, ${ok ? 0 : 1},
        ${ok ? input.at : null}, ${ok ? null : input.at}, ${input.errorCode ?? null}, NULL
      )
      ON CONFLICT (provider, month) DO UPDATE SET
        calls = market_data_usage.calls + 1,
        consecutive_failures = CASE WHEN ${ok} THEN 0 ELSE market_data_usage.consecutive_failures + 1 END,
        last_success_at = CASE WHEN ${ok} THEN ${input.at}::timestamptz ELSE market_data_usage.last_success_at END,
        last_error_at = CASE WHEN ${ok} THEN market_data_usage.last_error_at ELSE ${input.at}::timestamptz END,
        last_error = CASE WHEN ${ok} THEN market_data_usage.last_error ELSE ${input.errorCode ?? null} END,
        circuit_open_until = CASE
          WHEN ${ok} THEN NULL
          WHEN market_data_usage.consecutive_failures + 1 >= ${FAILURES_TO_OPEN} THEN ${openUntil}::timestamptz
          ELSE market_data_usage.circuit_open_until
        END
    `);
    await this.db.client.$executeRaw(Prisma.sql`
      INSERT INTO weather_call_days (day, calls) VALUES (${dayOf(input.day)}::date, 1)
      ON CONFLICT (day) DO UPDATE SET calls = weather_call_days.calls + 1
    `);
  }

  async saveForecast(row: WeatherForecast): Promise<void> {
    await this.db.client.weatherForecast.upsert({
      create: {
        ...row,
        daily: row.daily as Prisma.InputJsonValue,
        hourly: row.hourly as Prisma.InputJsonValue,
      },
      update: {
        daily: row.daily as Prisma.InputJsonValue,
        fetched_at: row.fetched_at,
        hourly: row.hourly as Prisma.InputJsonValue,
        timezone: row.timezone,
      },
      where: { location_key: row.location_key },
    });
  }

  async saveGeocode(row: WeatherGeocode): Promise<void> {
    await this.db.client.weatherGeocode.upsert({
      create: { ...row, results: row.results as Prisma.InputJsonValue },
      update: { fetched_at: row.fetched_at, results: row.results as Prisma.InputJsonValue },
      where: { query_key: row.query_key },
    });
  }

  async saveNormals(row: WeatherClimateNormal): Promise<void> {
    await this.db.client.weatherClimateNormal.upsert({
      create: { ...row, days: row.days as Prisma.InputJsonValue },
      update: { days: row.days as Prisma.InputJsonValue, fetched_at: row.fetched_at },
      where: {
        location_key_from_year_to_year: {
          from_year: row.from_year,
          location_key: row.location_key,
          to_year: row.to_year,
        },
      },
    });
  }

  async setDestinationGeo(destinationId: string, geo: GeoWrite, now: Date): Promise<void> {
    await this.db.client.tripDestination.update({
      data: {
        geo_elevation_m: geo.elevation,
        geo_label: geo.label,
        geo_latitude: geo.latitude,
        geo_longitude: geo.longitude,
        geo_resolved_at: now,
        geo_source_id: geo.sourceId,
        geo_status: geo.status,
        geo_timezone: geo.timezone,
      },
      where: { id: destinationId },
    });
  }
}
