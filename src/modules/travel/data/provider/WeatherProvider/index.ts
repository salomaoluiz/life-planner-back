import { Inject, Injectable } from '@nestjs/common';

import { EnvService } from '@shared/infra/env/env.service';
import { IOpenMeteo } from '@shared/infra/weather/open-meteo';
import {
  ForecastDayRow,
  ForecastHourRow,
  HistoryDayRow,
  WeatherCity,
} from '@travel/domain/entity/TripWeatherEntity';
import { IWeatherProvider, WeatherUnavailableError } from '@travel/domain/port/IWeatherProvider';
import { ITripWeatherRepository } from '@travel/domain/repository';
import { localDateIn } from '@travel/domain/service/WeatherKeys';

const USAGE_TIME_ZONE = 'America/Sao_Paulo';

// Spec 158 FR 3: every provider call passes the gate (weather enabled, circuit closed, daily cap of our own, São Paulo
// date) and is counted in `market_data_usage` with provider OPEN_METEO. The timeout lives in the wrapper.
@Injectable()
export class WeatherProvider implements IWeatherProvider {
  constructor(
    @Inject('IOpenMeteo') private readonly client: IOpenMeteo,
    @Inject('ITripWeatherRepository') private readonly repository: ITripWeatherRepository,
    private readonly env: EnvService,
  ) {}

  private async gated<T>(call: () => Promise<T>): Promise<T> {
    if (!this.env.weatherEnabled) {
      throw new WeatherUnavailableError('DISABLED');
    }

    const now = new Date();
    const day = localDateIn(now, USAGE_TIME_ZONE);
    const usage = await this.repository.findUsage(day);

    if (usage.circuitOpenUntil && usage.circuitOpenUntil > now) {
      throw new WeatherUnavailableError('CIRCUIT_OPEN');
    }
    if (usage.callsToday >= this.env.weatherDailyCallLimit) {
      throw new WeatherUnavailableError('DAILY_LIMIT');
    }

    const record = async (errorCode?: string) => {
      try {
        await this.repository.recordCall({
          at: new Date(),
          circuitMinutes: this.env.weatherCircuitMinutes,
          day,
          errorCode,
        });
      } catch {
        // Counting is best effort: it never fails the weather read.
      }
    };

    try {
      const result = await call();

      await record();

      return result;
    } catch {
      await record('FAILED');

      throw new WeatherUnavailableError('FAILED');
    }
  }

  async getDailyHistory(
    latitude: number,
    longitude: number,
    from: string,
    to: string,
  ): Promise<HistoryDayRow[]> {
    return this.gated(async () => this.client.getDailyHistory(latitude, longitude, from, to));
  }

  async getForecast(
    latitude: number,
    longitude: number,
  ): Promise<{ daily: ForecastDayRow[]; hourly: ForecastHourRow[]; timezone: string }> {
    return this.gated(async () => this.client.getForecast(latitude, longitude));
  }

  async searchCities(
    name: string,
    countryCode: string,
    count: number,
    language: 'en' | 'pt',
  ): Promise<WeatherCity[]> {
    return this.gated(async () => this.client.searchCities(name, countryCode, count, language));
  }
}
