import { Inject, Injectable, OnModuleInit } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IScheduler } from '@shared/infra/scheduler/types';
import { CleanupTripWeatherUseCase } from '@travel/application/use-case/CleanupTripWeatherUseCase';

export const TRIP_WEATHER_CLEANUP_NAME = 'trip-weather-cleanup';
export const TRIP_WEATHER_CLEANUP_LOCK_KEY = 158001;

// Spec 158 section 6: daily at 04:30 São Paulo (after the attachment sweep), one advisory lock for the run, off with
// `WEATHER_ENABLED=false`.
@Injectable()
export class TripWeatherCleanupJob implements OnModuleInit {
  constructor(
    @Inject('IScheduler') private readonly scheduler: IScheduler,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly env: EnvService,
    private readonly database: Database,
    private readonly cleanup: CleanupTripWeatherUseCase,
  ) {}

  onModuleInit(): void {
    if (!this.env.weatherEnabled) {
      this.logger.log(LogLevel.INFO, 'Weather cleanup job is disabled', {
        module: 'TripWeatherCleanupJob',
      });

      return;
    }

    this.scheduler.cron(
      TRIP_WEATHER_CLEANUP_NAME,
      '0 30 4 * * *',
      'America/Sao_Paulo',
      async () => {
        const ran = await this.database.withAdvisoryLock(
          TRIP_WEATHER_CLEANUP_LOCK_KEY,
          async () => {
            await this.cleanup.execute({});
            this.logger.log(LogLevel.INFO, 'Weather cleanup finished', {
              module: 'TripWeatherCleanupJob',
            });
          },
        );

        if (!ran) {
          this.logger.log(
            LogLevel.INFO,
            'Weather cleanup skipped: another instance holds the lock',
            {
              module: 'TripWeatherCleanupJob',
            },
          );
        }
      },
    );
  }
}
