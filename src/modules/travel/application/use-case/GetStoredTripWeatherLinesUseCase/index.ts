import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { TripDestinationEntity } from '@travel/domain/entity/TripEntity';
import { ForecastDayRow } from '@travel/domain/entity/TripWeatherEntity';
import { WEATHER_FORECAST_DAYS, WEATHER_STORED_FORECAST_MS } from '@travel/domain/enum';
import { ITripWeatherRepository } from '@travel/domain/repository';
import { localDateIn, locationKey } from '@travel/domain/service/WeatherKeys';

export interface GetStoredTripWeatherLinesInput {
  now: Date;
  trips: StoredWeatherTrip[];
}
export interface StoredWeatherLine {
  // Several cities are folded together (the itinerary rule needs another read the Home does not make).
  line: {
    cities: number;
    destinationId: string;
    max: number;
    min: number;
    rainDays: number;
  } | null;
  // The first day of the trip in the first city that has a stored forecast (eve summary, spec 158 FR 27).
  startDay: {
    city: string;
    date: string;
    max: number;
    min: number;
    rainChance: null | number;
  } | null;
}
export interface StoredWeatherTrip {
  destinations: Pick<TripDestinationEntity, 'geo' | 'id' | 'name'>[];
  endDate?: string;
  id: string;
  startDate?: string;
}

const RAIN_CHANCE = 50;
const RAIN_MM = 2;
const DAY_MS = 86_400_000;

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

// Spec 158 FR 24 and 27: weather lines from STORED forecasts only (no provider call), accepted up to 24 h old. One read of
// the forecast table for every trip.
export class GetStoredTripWeatherLinesUseCase implements UseCaseWithParams<
  GetStoredTripWeatherLinesInput,
  Map<string, StoredWeatherLine>
> {
  constructor(@Inject('ITripWeatherRepository') private readonly weather: ITripWeatherRepository) {}

  async execute(input: GetStoredTripWeatherLinesInput): Promise<Map<string, StoredWeatherLine>> {
    const keys = [
      ...new Set(
        input.trips.flatMap((trip) =>
          trip.destinations.flatMap((destination) =>
            destination.geo
              ? [locationKey(destination.geo.latitude, destination.geo.longitude)]
              : [],
          ),
        ),
      ),
    ];
    const rows = new Map(
      (keys.length ? await this.weather.findForecasts(keys) : []).map((row) => [
        row.locationKey,
        row,
      ]),
    );
    const result = new Map<string, StoredWeatherLine>();

    for (const trip of input.trips) {
      if (trip.startDate === undefined || trip.endDate === undefined) {
        continue;
      }
      const days: {
        day: ForecastDayRow;
        destination: StoredWeatherTrip['destinations'][number];
      }[] = [];
      const cities = new Set<string>();
      let startDay: StoredWeatherLine['startDay'] = null;

      for (const destination of trip.destinations) {
        const row = destination.geo
          ? rows.get(locationKey(destination.geo.latitude, destination.geo.longitude))
          : undefined;

        if (
          !destination.geo ||
          !row ||
          input.now.getTime() - row.fetchedAt.getTime() > WEATHER_STORED_FORECAST_MS
        ) {
          continue;
        }

        const today = localDateIn(input.now, destination.geo.timezone);
        const from = today > trip.startDate ? today : trip.startDate;
        const to =
          trip.endDate < addDays(today, WEATHER_FORECAST_DAYS - 1)
            ? trip.endDate
            : addDays(today, WEATHER_FORECAST_DAYS - 1);
        const inWindow = row.daily.filter(
          (day) => day.date >= from && day.date <= to && day.max !== null && day.min !== null,
        );

        if (inWindow.length === 0) {
          continue;
        }

        cities.add(destination.id);
        days.push(...inWindow.map((day) => ({ day, destination })));

        const first = row.daily.find((day) => day.date === trip.startDate);

        if (!startDay && first && first.max !== null && first.min !== null) {
          startDay = {
            city: destination.name,
            date: first.date,
            max: Math.round(first.max),
            min: Math.round(first.min),
            rainChance: first.rainChance,
          };
        }
      }

      result.set(trip.id, {
        line:
          days.length === 0
            ? null
            : {
                cities: cities.size,
                destinationId: days[0].destination.id,
                max: Math.round(Math.max(...days.map(({ day }) => day.max as number))),
                min: Math.round(Math.min(...days.map(({ day }) => day.min as number))),
                rainDays: days.filter(
                  ({ day }) =>
                    (day.rainChance ?? 0) >= RAIN_CHANCE || (day.precipitation ?? 0) >= RAIN_MM,
                ).length,
              },
        startDay,
      });
    }

    return result;
  }
}
