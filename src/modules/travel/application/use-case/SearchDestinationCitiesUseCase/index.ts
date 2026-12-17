import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SearchDestinationCitiesInput,
  SearchDestinationCitiesSchema,
} from '@travel/application/dto/Weather';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { resolveGeocode } from '@travel/application/service/WeatherData';
import { IWeatherProvider } from '@travel/domain/port/IWeatherProvider';
import { ITripRepository, ITripWeatherRepository } from '@travel/domain/repository';
import { locationKey, normalsRange } from '@travel/domain/service/WeatherKeys';

export interface CityCandidate {
  elevation: null | number;
  name: string;
  region: null | string;
  sourceId: number;
  timezone: string;
  typical?: { max: number; min: number; month: string };
}
export interface CityCandidates {
  items: CityCandidate[];
  selectedSourceId: null | number;
}

// Spec 158 FR 6: up to 5 cities of the destination's country for `q` (default the destination name), each with the
// typical min/max of the first trip month taken only from the stored normals.
export class SearchDestinationCitiesUseCase implements UseCaseWithParams<
  SearchDestinationCitiesInput,
  CityCandidates
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripWeatherRepository') private readonly weather: ITripWeatherRepository,
    @Inject('IWeatherProvider') private readonly provider: IWeatherProvider,
  ) {}

  async execute(params: SearchDestinationCitiesInput): Promise<CityCandidates> {
    const input = validate(SearchDestinationCitiesSchema, params);
    const now = input.now ?? new Date();
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const destination = trip.destinations.find((item) => item.id === input.destinationId);

    if (!destination) {
      throw new NotFoundException();
    }

    const cities = await resolveGeocode(
      { provider: this.provider, weather: this.weather },
      input.q ?? destination.name,
      destination.countryCode,
      input.language,
      now,
    );

    if (cities === null) {
      // A 4xx on purpose: the app treats a 5xx as fatal (it reaches the error boundary), a refusal is shown in the modal.
      throw tripRefusal('WEATHER_UNAVAILABLE', 'The weather service is unavailable right now');
    }

    const month = trip.startDate.slice(0, 7);
    const keys = cities.map((city) => locationKey(city.latitude, city.longitude));
    const normals = await this.weather.findNormals(keys, normalsRange(now));

    return {
      items: cities.map((city, index) => {
        const row = normals.find((item) => item.locationKey === keys[index]);
        const days = row?.days.filter((day) => day.key.startsWith(`${month.slice(5)}-`)) ?? [];
        const typical =
          days.length > 0
            ? {
                max: Math.round(days.reduce((sum, day) => sum + day.max, 0) / days.length),
                min: Math.round(days.reduce((sum, day) => sum + day.min, 0) / days.length),
                month,
              }
            : undefined;

        return {
          elevation: city.elevation,
          name: city.name,
          region: city.admin1,
          sourceId: city.sourceId,
          timezone: city.timezone,
          ...(typical ? { typical } : {}),
        };
      }),
      selectedSourceId: destination.geo?.sourceId ?? null,
    };
  }
}
