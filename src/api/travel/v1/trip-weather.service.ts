import { Injectable } from '@nestjs/common';

import {
  CityCandidatesApiType,
  DestinationCityApiType,
  WeatherApiType,
} from '@api/travel/v1/dto/weather.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { GetTripWeatherUseCase } from '@travel/application/use-case/GetTripWeatherUseCase';
import { SearchDestinationCitiesUseCase } from '@travel/application/use-case/SearchDestinationCitiesUseCase';
import { SetDestinationCityUseCase } from '@travel/application/use-case/SetDestinationCityUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripWeather, WeatherDay } from '@travel/domain/entity/TripWeatherEntity';
import { WeatherDayKind } from '@travel/domain/enum';

type Language = 'en' | 'pt';

function defined<T extends Record<string, unknown>>(
  fields: T,
): { [K in keyof T]?: NonNullable<T[K]> } {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== null && value !== undefined),
  ) as { [K in keyof T]?: NonNullable<T[K]> };
}
function toDayOutput(day: WeatherDay): WeatherApiType['days'][number] {
  if (day.kind === WeatherDayKind.NONE) {
    return {
      date: day.date,
      ...(day.destinationId ? { destinationId: day.destinationId } : {}),
      kind: day.kind,
      reason: day.reason,
    };
  }
  if (day.kind === WeatherDayKind.FORECAST) {
    return {
      ...defined({
        apparentMax: day.apparentMax,
        precipitationMm: day.precipitationMm,
        rainChance: day.rainChance,
        sunrise: day.sunrise,
        sunset: day.sunset,
        uvMax: day.uvMax,
        windMaxKmh: day.windMaxKmh,
      }),
      condition: day.condition,
      date: day.date,
      destinationId: day.destinationId,
      kind: day.kind,
      max: day.max,
      min: day.min,
      periods: day.periods.map((period) => ({
        key: period.key,
        ...defined({ rainChance: period.rainChance, temp: period.temp }),
      })),
    };
  }

  return {
    ...defined({ sunrise: day.sunrise, sunset: day.sunset }),
    condition: day.condition,
    date: day.date,
    destinationId: day.destinationId,
    forecastFrom: day.forecastFrom,
    kind: day.kind,
    max: day.max,
    maxRange: day.maxRange,
    min: day.min,
    precipitationMm: day.precipitationMm,
    rainChance: day.rainChance,
    windMaxKmh: day.windMaxKmh,
    years: day.years,
  };
}
function toWeatherOutput(weather: TripWeather): WeatherApiType {
  return {
    cityMode: weather.cityMode,
    days: weather.days.map(toDayOutput),
    destinations: weather.destinations.map((destination) => ({
      countryCode: destination.countryCode,
      ...(destination.geoLabel ? { geoLabel: destination.geoLabel } : {}),
      geoStatus: destination.geoStatus,
      id: destination.id,
      name: destination.name,
    })),
    ...(weather.error ? { error: weather.error } : {}),
    ...(weather.fetchedAt ? { fetchedAt: weather.fetchedAt.toISOString() } : {}),
    stale: weather.stale,
    summaries: weather.summaries,
    truncated: weather.truncated,
    unavailable: weather.unavailable,
  };
}

// Spec 158: the API resolves who the caller is and the owners they read; every rule lives in the use cases.
@Injectable()
export class TripWeatherService {
  constructor(
    private readonly getTripWeatherUseCase: GetTripWeatherUseCase,
    private readonly searchDestinationCitiesUseCase: SearchDestinationCitiesUseCase,
    private readonly setDestinationCityUseCase: SetDestinationCityUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async cityCandidates(
    userId: string,
    id: string,
    destinationId: string,
    query: { q?: string },
    language: Language,
  ): Promise<CityCandidatesApiType> {
    const result = await this.searchDestinationCitiesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      destinationId,
      id,
      language,
      q: query.q,
    });

    return {
      items: result.items.map((item) => ({
        ...defined({ elevation: item.elevation, region: item.region }),
        name: item.name,
        sourceId: item.sourceId,
        timezone: item.timezone,
        ...(item.typical ? { typical: item.typical } : {}),
      })),
      ...(result.selectedSourceId === null ? {} : { selectedSourceId: result.selectedSourceId }),
    };
  }

  async get(
    userId: string,
    id: string,
    query: { destinationId?: string },
    language: Language,
  ): Promise<WeatherApiType> {
    const weather = await this.getTripWeatherUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      destinationId: query.destinationId,
      id,
      language,
    });

    return toWeatherOutput(weather);
  }

  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  async setCity(
    userId: string,
    id: string,
    destinationId: string,
    body: { q?: string; sourceId: number },
    language: Language,
  ): Promise<DestinationCityApiType> {
    const destination = await this.setDestinationCityUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      destinationId,
      id,
      language,
      q: body.q,
      sourceId: body.sourceId,
    });

    return {
      countryCode: destination.countryCode,
      ...(destination.geo ? { geoLabel: destination.geo.label } : {}),
      geoStatus: destination.geoStatus,
      id: destination.id,
      name: destination.name,
    };
  }
}
