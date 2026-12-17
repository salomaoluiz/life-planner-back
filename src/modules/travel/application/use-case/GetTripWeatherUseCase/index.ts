import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripWeatherInput, GetTripWeatherSchema } from '@travel/application/dto/Weather';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import {
  loadWeatherData,
  Place,
  resolveDestinations,
  WeatherData,
} from '@travel/application/service/WeatherData';
import { TripDestinationEntity, TripEntity } from '@travel/domain/entity/TripEntity';
import {
  ClimateNormalDay,
  ClimateNormalsRow,
  ForecastDayRow,
  ForecastRow,
  TripWeather,
  WeatherDay,
} from '@travel/domain/entity/TripWeatherEntity';
import {
  TripDestinationGeoStatus,
  TripStatus,
  WEATHER_FORECAST_FRESH_MS,
  WEATHER_FORECAST_USABLE_MS,
  WeatherDayKind,
  WeatherNoneReason,
} from '@travel/domain/enum';
import { IWeatherProvider, WeatherUnavailableReason } from '@travel/domain/port/IWeatherProvider';
import {
  ITripItineraryRepository,
  ITripRepository,
  ITripWeatherRepository,
} from '@travel/domain/repository';
import { normalsKeyOf } from '@travel/domain/service/ClimateNormals';
import {
  cityFor,
  cityModeOf,
  dayKindOf,
  forecastFromOf,
  weatherDatesOf,
} from '@travel/domain/service/TripWeatherDays';
import { conditionFromWmo } from '@travel/domain/service/WeatherCondition';
import { localDateIn, locationKey, normalsRange } from '@travel/domain/service/WeatherKeys';
import { periodsOf, summarizeDays } from '@travel/domain/service/WeatherSummary';

type Located = { geo: NonNullable<TripDestinationEntity['geo']> } & TripDestinationEntity;
interface PlannedDay {
  date: string;
  // The city exists but its weather location is not known yet (the lookup has not answered).
  destination: Located | null;
  destinationId: null | string;
  kind: null | WeatherDayKind.FORECAST | WeatherDayKind.TYPICAL;
  pending?: boolean;
}

function isLocated(destination: TripDestinationEntity | undefined): destination is Located {
  return destination !== undefined && destination.geo !== null;
}
function keyOf(destination: Located): string {
  return locationKey(destination.geo.latitude, destination.geo.longitude);
}
function placeOf(destination: Located): Place {
  return { latitude: destination.geo.latitude, longitude: destination.geo.longitude };
}

// Spec 158 FR 9–20 and section 7: the weather of every remaining day of a trip, each in the right city. Reads rows by key
// (one query per table), calls the provider only for missing or stale locations outside any transaction, and never fails
// because of the weather itself: a failure becomes `stale` or `unavailable`.
export class GetTripWeatherUseCase implements UseCaseWithParams<GetTripWeatherInput, TripWeather> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
    @Inject('ITripWeatherRepository') private readonly weather: ITripWeatherRepository,
    @Inject('IWeatherProvider') private readonly provider: IWeatherProvider,
  ) {}

  private assemble(
    day: PlannedDay,
    data: WeatherData,
    range: { from: number; to: number },
    now: Date,
  ): WeatherDay {
    const { destination } = day;

    if (!destination || !day.kind) {
      return {
        date: day.date,
        destinationId: day.destinationId,
        kind: WeatherDayKind.NONE,
        reason: day.pending ? WeatherNoneReason.UNAVAILABLE : WeatherNoneReason.NO_CITY,
      };
    }

    const key = keyOf(destination);

    if (day.kind === WeatherDayKind.FORECAST) {
      const forecast = this.forecastDay(data.forecasts.get(key), day.date, now);

      if (forecast) {
        return {
          apparentMax:
            forecast.day.apparentMax === null ? null : Math.round(forecast.day.apparentMax),
          condition: conditionFromWmo(forecast.day.code),
          date: day.date,
          destinationId: destination.id,
          kind: WeatherDayKind.FORECAST,
          max: Math.round(forecast.day.max as number),
          min: Math.round(forecast.day.min as number),
          periods: periodsOf(forecast.row.hourly, day.date),
          precipitationMm: forecast.day.precipitation,
          rainChance: forecast.day.rainChance,
          sunrise: forecast.day.sunrise?.slice(11, 16) ?? null,
          sunset: forecast.day.sunset?.slice(11, 16) ?? null,
          uvMax: forecast.day.uvMax === null ? null : Math.round(forecast.day.uvMax),
          windMaxKmh: forecast.day.windMax === null ? null : Math.round(forecast.day.windMax),
        };
      }
    }

    const normals = this.normalsDay(data.normals.get(key), day.date);

    if (!normals) {
      return {
        date: day.date,
        destinationId: destination.id,
        kind: WeatherDayKind.NONE,
        reason: WeatherNoneReason.UNAVAILABLE,
      };
    }

    return {
      condition: normals.condition,
      date: day.date,
      destinationId: destination.id,
      forecastFrom: forecastFromOf(day.date),
      kind: WeatherDayKind.TYPICAL,
      max: normals.max,
      maxRange: normals.maxRange,
      min: normals.min,
      precipitationMm: normals.precipitationMm,
      rainChance: normals.rainChance,
      sunrise: normals.sunrise,
      sunset: normals.sunset,
      windMaxKmh: normals.windMaxKmh,
      years: [range.from, range.to],
    };
  }

  async execute(params: GetTripWeatherInput): Promise<TripWeather> {
    const input = validate(GetTripWeatherSchema, params);
    const now = input.now ?? new Date();
    const deps = { provider: this.provider, weather: this.weather };
    let trip = requirePlanned(await loadReadableTrip(this.trips, input.accessibleOwners, input.id));
    const pending = trip.destinations.filter(
      (destination) => destination.geoStatus === TripDestinationGeoStatus.PENDING,
    );

    // FR 7: destinations that predate the feature (or whose lookup failed) are resolved on the first weather read.
    let failure: undefined | WeatherUnavailableReason;

    if (pending.length > 0) {
      failure = await resolveDestinations(
        deps,
        pending.map((destination) => ({
          countryCode: destination.countryCode,
          id: destination.id,
          name: destination.name,
          tripId: trip.id,
        })),
        input.language,
        now,
      );
      trip = requirePlanned(await loadReadableTrip(this.trips, input.accessibleOwners, input.id));
    }

    const destinations = trip.destinations;

    if (
      input.destinationId &&
      !isLocated(destinations.find((item) => item.id === input.destinationId))
    ) {
      throw tripRefusal(
        'WEATHER_DESTINATION_INVALID',
        'The destination is not part of the trip or has no weather city',
      );
    }

    function view(days: WeatherDay[], flags: Partial<TripWeather> = {}): TripWeather {
      return {
        cityMode: cityModeOf({
          destinations,
          itineraryCities: new Map(),
          selectedId: input.destinationId,
        }),
        days,
        destinations: destinations.map((destination) => ({
          countryCode: destination.countryCode,
          geoLabel: destination.geo?.label ?? null,
          geoStatus: destination.geoStatus,
          id: destination.id,
          name: destination.name,
        })),
        fetchedAt: null,
        stale: false,
        summaries: [],
        truncated: false,
        unavailable: false,
        ...flags,
      };
    }

    if (trip.status === TripStatus.DONE || trip.status === TripStatus.CANCELLED) {
      return view([]);
    }

    const itineraryCities = await this.itineraryCities(trip, input.destinationId);
    const context = { destinations, itineraryCities, selectedId: input.destinationId };
    const referenceZone = destinations.find(isLocated)?.geo.timezone ?? 'UTC';
    const { dates, truncated } = weatherDatesOf(trip, localDateIn(now, referenceZone));
    const plan = this.plan(dates, destinations, context, now);

    if (plan.length === 0) {
      return { ...view([], { truncated }), cityMode: cityModeOf(context) };
    }

    const range = normalsRange(now);
    const data = await this.load(plan, range, now, deps);
    const days = plan.map((day) => this.assemble(day, data, range, now));
    const used = days.flatMap((day, index) =>
      day.kind === WeatherDayKind.FORECAST && plan[index].destination
        ? [data.forecasts.get(keyOf(plan[index].destination as Located))]
        : [],
    );
    const fetchedAt = used.reduce<Date | null>(
      (oldest, row) =>
        row && (oldest === null || row.fetchedAt < oldest) ? row.fetchedAt : oldest,
      null,
    );
    const answered = days.some((day) => day.kind !== WeatherDayKind.NONE);
    const error = failure ?? data.failure;

    return {
      ...view(days, {
        fetchedAt,
        stale:
          fetchedAt !== null && now.getTime() - fetchedAt.getTime() >= WEATHER_FORECAST_FRESH_MS,
        summaries: summarizeDays(days),
        truncated,
        unavailable:
          !answered &&
          days.some(
            (day) =>
              day.kind === WeatherDayKind.NONE && day.reason === WeatherNoneReason.UNAVAILABLE,
          ),
        ...(error ? { error } : {}),
      }),
      cityMode: cityModeOf(context),
    };
  }

  // FR 20: a stored forecast older than 48 h is not used for FORECAST days.
  private forecastDay(
    row: ForecastRow | undefined,
    date: string,
    now: Date,
  ): { day: ForecastDayRow; row: ForecastRow } | null {
    if (!row || now.getTime() - row.fetchedAt.getTime() > WEATHER_FORECAST_USABLE_MS) {
      return null;
    }

    const day = row.daily.find((item) => item.date === date);

    return day && day.max !== null && day.min !== null ? { day, row } : null;
  }

  private async itineraryCities(
    trip: TripEntity,
    selectedId?: string,
  ): Promise<Map<string, string>> {
    if (selectedId) {
      return new Map();
    }

    const known = new Set(trip.destinations.map((destination) => destination.id));
    const days = await this.itinerary.listDays(trip.id);

    return new Map(
      days.flatMap((day) =>
        day.destinationId && known.has(day.destinationId)
          ? [[day.date, day.destinationId] as const]
          : [],
      ),
    );
  }

  private async load(
    plan: PlannedDay[],
    range: { from: number; to: number },
    now: Date,
    deps: { provider: IWeatherProvider; weather: ITripWeatherRepository },
  ): Promise<WeatherData> {
    const forecastPlaces = new Map<string, Place>();
    const normalsPlaces = new Map<string, Place>();

    for (const day of plan) {
      if (day.destination && day.kind === WeatherDayKind.FORECAST) {
        forecastPlaces.set(keyOf(day.destination), placeOf(day.destination));
      }
      if (day.destination && day.kind === WeatherDayKind.TYPICAL) {
        normalsPlaces.set(keyOf(day.destination), placeOf(day.destination));
      }
    }

    try {
      const data = await loadWeatherData(deps, { forecastPlaces, normalsPlaces, now, range });
      const fallback = new Map<string, Place>();

      // A forecast day with no usable forecast falls back to the typical climate of its city.
      for (const day of plan) {
        if (
          day.destination &&
          day.kind === WeatherDayKind.FORECAST &&
          !this.forecastDay(data.forecasts.get(keyOf(day.destination)), day.date, now) &&
          !data.normals.has(keyOf(day.destination))
        ) {
          fallback.set(keyOf(day.destination), placeOf(day.destination));
        }
      }
      if (fallback.size > 0) {
        const extra = await loadWeatherData(deps, {
          forecastPlaces: new Map(),
          normalsPlaces: fallback,
          now,
          range,
        });

        for (const [key, row] of extra.normals) {
          data.normals.set(key, row);
        }
        data.failure = data.failure ?? extra.failure;
      }

      return data;
    } catch {
      return {
        failure: 'FAILED',
        fetchFailed: true,
        forecasts: new Map(),
        normals: new Map(),
      };
    }
  }

  private normalsDay(row: ClimateNormalsRow | undefined, date: string): ClimateNormalDay | null {
    const key = normalsKeyOf(date);

    return row?.days.find((day) => day.key === key) ?? null;
  }

  private plan(
    dates: string[],
    destinations: TripDestinationEntity[],
    context: {
      destinations: { id: string }[];
      itineraryCities: Map<string, string>;
      selectedId?: string;
    },
    now: Date,
  ): PlannedDay[] {
    return dates.flatMap((date): PlannedDay[] => {
      const destinationId = cityFor(date, context);
      const destination = destinations.find((item) => item.id === destinationId);

      if (!isLocated(destination)) {
        return [
          {
            date,
            destination: null,
            destinationId,
            kind: null,
            pending: destination?.geoStatus === TripDestinationGeoStatus.PENDING,
          },
        ];
      }

      const kind = dayKindOf(date, localDateIn(now, destination.geo.timezone));

      if (kind === 'PAST') {
        return [];
      }

      return [
        {
          date,
          destination,
          destinationId,
          kind: kind === 'FORECAST' ? WeatherDayKind.FORECAST : WeatherDayKind.TYPICAL,
        },
      ];
    });
  }
}
