import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { TripFxAlertCandidate } from '@travel/domain/entity/TripCurrencyEntity';
import { ITripCurrencyRepository } from '@travel/domain/repository';

// Spec 162 FR 17: the active plans with an alert, grouped by the tick that sends them (internal, no caller).
export class FindActiveFxAlertsUseCase implements UseCaseWithParams<
  { today: string },
  TripFxAlertCandidate[]
> {
  constructor(
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: { today: string }): Promise<TripFxAlertCandidate[]> {
    return this.currency.findActiveAlerts(params.today);
  }
}
