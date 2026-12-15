import {
  ClimateNormalsRow,
  ForecastRow,
  WeatherCity,
} from '@travel/domain/entity/TripWeatherEntity';
import {
  TripDestinationGeoStatus,
  WEATHER_FORECAST_FRESH_MS,
  WEATHER_GEOCODE_RETRY_MS,
  WEATHER_MAX_FETCHES_PER_REQUEST,
} from '@travel/domain/enum';
import {
  IWeatherProvider,
  WeatherUnavailableError,
  WeatherUnavailableReason,
} from '@travel/domain/port/IWeatherProvider';
import { DestinationToResolve, ITripWeatherRepository } from '@travel/domain/repository';
import { buildClimateNormals } from '@travel/domain/service/ClimateNormals';
import { geocodeKey } from '@travel/domain/service/WeatherKeys';

export interface Place {
  latitude: number;
  longitude: number;
}
export interface WeatherDeps {
  provider: IWeatherProvider;
  weather: ITripWeatherRepository;
}
export type WeatherLanguage = 'en' | 'pt';

const GEOCODE_COUNT = 5;

// The reason a provider call did not answer: the gate's own refusal, or FAILED for anything else.
export function reasonOf(error: unknown): WeatherUnavailableReason {
  return error instanceof WeatherUnavailableError ? error.reason : 'FAILED';
}

// "Lisboa, Lisboa, Portugal": name, region (when there is one) and country.
export function labelOf(city: WeatherCity): string {
  return [city.name, city.admin1, city.country].filter((part) => part && part !== '').join(', ');
}

// Spec 158 FR 8: geocoding results are cached by name, country and language without expiry; an empty result is retried
// after 30 days. Returns `null` when the provider is unavailable and nothing is cached.
export async function resolveGeocode(
  deps: WeatherDeps,
  name: string,
  countryCode: string,
  language: WeatherLanguage,
  now: Date,
  failures: WeatherUnavailableReason[] = [],
): Promise<null | WeatherCity[]> {
  const queryKey = geocodeKey(name, countryCode, language);
  const [cached] = await deps.weather.findGeocodes([queryKey]);

  if (
    cached &&
    (cached.results.length > 0 ||
      now.getTime() - cached.fetchedAt.getTime() < WEATHER_GEOCODE_RETRY_MS)
  ) {
    return cached.results;
  }

  try {
    const results = await deps.provider.searchCities(
      name.trim(),
      countryCode,
      GEOCODE_COUNT,
      language,
    );

    await deps.weather.saveGeocode({ fetchedAt: now, queryKey, results });

    return results;
  } catch (error) {
    failures.push(reasonOf(error));

    return cached?.results ?? null;
  }
}

// FR 5: 0 results → NOT_FOUND, 1 → RESOLVED, more → AMBIGUOUS with the first. A failed lookup leaves the destination
// PENDING (resolved on the next weather read). Never throws.
export interface WeatherData {
  failure?: WeatherUnavailableReason;
  fetchFailed: boolean;
  forecasts: Map<string, ForecastRow>;
  normals: Map<string, ClimateNormalsRow>;
}
export interface WeatherDataInput {
  forecastPlaces: Map<string, Place>;
  normalsPlaces: Map<string, Place>;
  now: Date;
  range: { from: number; to: number };
}

export async function resolveDestinations(
  deps: WeatherDeps,
  destinations: DestinationToResolve[],
  language: WeatherLanguage,
  now: Date,
): Promise<undefined | WeatherUnavailableReason> {
  const failures: WeatherUnavailableReason[] = [];
  const lookups = new Map<string, Promise<null | WeatherCity[]>>();

  for (const destination of destinations) {
    const key = geocodeKey(destination.name, destination.countryCode, language);

    if (!lookups.has(key)) {
      lookups.set(
        key,
        resolveGeocode(deps, destination.name, destination.countryCode, language, now, failures),
      );
    }
  }

  await Promise.all(
    destinations.map(async (destination) => {
      const results = await lookups.get(
        geocodeKey(destination.name, destination.countryCode, language),
      );

      if (results === null || results === undefined) {
        return;
      }
      if (results.length === 0) {
        await deps.weather.setDestinationGeo(
          destination.id,
          { city: null, label: null, status: TripDestinationGeoStatus.NOT_FOUND },
          now,
        );

        return;
      }

      await deps.weather.setDestinationGeo(
        destination.id,
        {
          city: results[0],
          label: labelOf(results[0]),
          status:
            results.length === 1
              ? TripDestinationGeoStatus.RESOLVED
              : TripDestinationGeoStatus.AMBIGUOUS,
        },
        now,
      );
    }),
  );

  return failures[0];
}

// FR 19: one query per table for every location, then the provider only for missing or stale ones (forecasts first, at
// most 3 locations per request, in parallel). A failed fetch keeps the stored row.
export async function loadWeatherData(
  deps: WeatherDeps,
  input: WeatherDataInput,
): Promise<WeatherData> {
  const forecastKeys = [...input.forecastPlaces.keys()];
  const normalsKeys = [...input.normalsPlaces.keys()];
  const [storedForecasts, storedNormals] = await Promise.all([
    forecastKeys.length ? deps.weather.findForecasts(forecastKeys) : [],
    normalsKeys.length ? deps.weather.findNormals(normalsKeys, input.range) : [],
  ]);
  const data: WeatherData = {
    fetchFailed: false,
    forecasts: new Map(storedForecasts.map((row) => [row.locationKey, row])),
    normals: new Map(storedNormals.map((row) => [row.locationKey, row])),
  };
  const jobs: (() => Promise<void>)[] = [];

  for (const [key, place] of input.forecastPlaces) {
    const row = data.forecasts.get(key);

    if (!row || input.now.getTime() - row.fetchedAt.getTime() >= WEATHER_FORECAST_FRESH_MS) {
      jobs.push(async () => {
        const payload = await deps.provider.getForecast(place.latitude, place.longitude);
        const fresh: ForecastRow = {
          daily: payload.daily,
          fetchedAt: input.now,
          hourly: payload.hourly,
          locationKey: key,
          timezone: payload.timezone,
        };

        await deps.weather.saveForecast(fresh);
        data.forecasts.set(key, fresh);
      });
    }
  }
  for (const [key, place] of input.normalsPlaces) {
    if (!data.normals.has(key)) {
      jobs.push(async () => {
        const history = await deps.provider.getDailyHistory(
          place.latitude,
          place.longitude,
          `${input.range.from}-01-01`,
          `${input.range.to}-12-31`,
        );
        const fresh: ClimateNormalsRow = {
          days: buildClimateNormals(history, input.range),
          fetchedAt: input.now,
          fromYear: input.range.from,
          locationKey: key,
          toYear: input.range.to,
        };

        await deps.weather.saveNormals(fresh);
        data.normals.set(key, fresh);
      });
    }
  }

  const results = await Promise.allSettled(
    jobs.slice(0, WEATHER_MAX_FETCHES_PER_REQUEST).map(async (job) => job()),
  );

  const rejected = results.find(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );

  data.fetchFailed = rejected !== undefined;
  data.failure = rejected ? reasonOf(rejected.reason) : undefined;

  return data;
}
