import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ITripCurrencyRepository } from '@travel/domain/repository';

// Spec 162 FR 17: remembers the São Paulo day of the last alert so a plan is notified once a day.
export class MarkFxAlertSentUseCase implements UseCaseWithParams<
  { day: string; tripId: string },
  void
> {
  constructor(
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: { day: string; tripId: string }): Promise<void> {
    await this.currency.markAlertSent(params.tripId, params.day);
  }
}
