import { Injectable } from '@nestjs/common';

import { FxRateApiOutput } from '@api/finance/v1/dto/fx-rate.dto';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';

// Spec 145 FR 12: market data without owner; the use case lives in the module that owns `fx_rate_history`.
@Injectable()
export class FxRateService {
  constructor(private readonly getFxRateForDateUseCase: GetFxRateForDateUseCase) {}

  async find(
    userId: string,
    currency: string,
    date: string,
    today: string,
  ): Promise<FxRateApiOutput> {
    const view = await this.getFxRateForDateUseCase.execute({ currency, date, today, userId });

    return {
      currency: view.currency,
      date: view.date,
      quotedAt: view.quotedAt.toISOString(),
      rate: view.rate,
      source: view.source,
    };
  }
}
