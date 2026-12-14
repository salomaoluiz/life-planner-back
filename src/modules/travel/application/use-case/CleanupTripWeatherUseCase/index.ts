import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ITripWeatherRepository } from '@travel/domain/repository';

// Spec 158 section 6: forecasts older than 7 days and normals whose range ended more than 2 years ago are deleted. The
// weather tables have no owner, so no purge by owner exists.
export class CleanupTripWeatherUseCase implements UseCaseWithParams<{ now?: Date }, void> {
  constructor(@Inject('ITripWeatherRepository') private readonly weather: ITripWeatherRepository) {}

  async execute(params: { now?: Date }): Promise<void> {
    await this.weather.deleteOldWeather(params.now ?? new Date());
  }
}
