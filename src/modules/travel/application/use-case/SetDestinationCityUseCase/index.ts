import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SetDestinationCityInput, SetDestinationCitySchema } from '@travel/application/dto/Weather';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { labelOf, resolveGeocode } from '@travel/application/service/WeatherData';
import { TripDestinationEntity } from '@travel/domain/entity/TripEntity';
import { TripDestinationGeoStatus } from '@travel/domain/enum';
import { IWeatherProvider } from '@travel/domain/port/IWeatherProvider';
import { ITripRepository, ITripWeatherRepository } from '@travel/domain/repository';

// Spec 158 FR 6: choosing the city is a trip edit (archived family 422). The server re-reads the candidate by id from the
// geocode cache or the provider; an unknown id, or a city of another country, is 422 WEATHER_CITY_INVALID. The destination
// name typed by the user never changes, and nothing is recorded in the activity history (P11).
export class SetDestinationCityUseCase implements UseCaseWithParams<
  SetDestinationCityInput,
  TripDestinationEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripWeatherRepository') private readonly weather: ITripWeatherRepository,
    @Inject('IWeatherProvider') private readonly provider: IWeatherProvider,
  ) {}

  async execute(params: SetDestinationCityInput): Promise<TripDestinationEntity> {
    const input = validate(SetDestinationCitySchema, params);
    const now = input.now ?? new Date();
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const destination = trip.destinations.find((item) => item.id === input.destinationId);

    if (!destination) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, trip);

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

    const city = cities.find(
      (item) => item.sourceId === input.sourceId && item.countryCode === destination.countryCode,
    );

    if (!city) {
      throw tripRefusal('WEATHER_CITY_INVALID', 'The city is not a candidate of this destination');
    }

    const label = labelOf(city);

    await this.weather.setDestinationGeo(
      destination.id,
      { city, label, status: TripDestinationGeoStatus.MANUAL },
      now,
    );

    return {
      ...destination,
      geo: {
        elevation: city.elevation,
        label,
        latitude: city.latitude,
        longitude: city.longitude,
        sourceId: city.sourceId,
        timezone: city.timezone,
      },
      geoStatus: TripDestinationGeoStatus.MANUAL,
    };
  }
}
