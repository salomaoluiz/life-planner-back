import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ResolveDestinationGeoInput,
  ResolveDestinationGeoSchema,
} from '@travel/application/dto/Weather';
import { resolveDestinations } from '@travel/application/service/WeatherData';
import { IWeatherProvider } from '@travel/domain/port/IWeatherProvider';
import { ITripWeatherRepository } from '@travel/domain/repository';

// Spec 158 FR 5: after the trip transaction commits, the PENDING destinations get their weather city. Never throws: a
// failed lookup leaves the destination PENDING and the next weather read resolves it.
export class ResolveDestinationGeoUseCase implements UseCaseWithParams<
  ResolveDestinationGeoInput,
  void
> {
  constructor(
    @Inject('ITripWeatherRepository') private readonly weather: ITripWeatherRepository,
    @Inject('IWeatherProvider') private readonly provider: IWeatherProvider,
  ) {}

  async execute(params: ResolveDestinationGeoInput): Promise<void> {
    const input = validate(ResolveDestinationGeoSchema, params);

    if (input.destinationIds.length === 0) {
      return;
    }

    const destinations = await this.weather.findDestinations(input.destinationIds);

    await resolveDestinations(
      { provider: this.provider, weather: this.weather },
      destinations,
      input.language,
      input.now ?? new Date(),
    );
  }
}
