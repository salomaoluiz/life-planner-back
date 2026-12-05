import { Inject, Injectable } from '@nestjs/common';

import {
  FxRatesOnOrBeforeInput,
  FxRatesOnOrBeforeSchema,
} from '@investment/application/dto/Quotes';
import { IQuoteRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// A rate older than this many days is not "the rate of the day": the row counts as without rate (spec 145 rule 21).
export const FX_LOOKBACK_DAYS = 30;

export interface FxRateOnOrBefore {
  currency: string;
  date: string;
  rate: string;
}

function minusDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) - days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

// ONE query for every pair, then the latest stored row on or before each date inside the window.
@Injectable()
export class GetFxRatesOnOrBeforeUseCase implements UseCaseWithParams<
  FxRatesOnOrBeforeInput,
  FxRateOnOrBefore[]
> {
  constructor(@Inject('IQuoteRepository') private readonly quotes: IQuoteRepository) {}

  async execute(params: FxRatesOnOrBeforeInput): Promise<FxRateOnOrBefore[]> {
    const { needs } = validate(FxRatesOnOrBeforeSchema, params);

    if (needs.length === 0) {
      return [];
    }

    const dates = needs.map((need) => need.date).sort();
    const rows = await this.quotes.findFxHistoryOfPairs(
      [...new Set(needs.map((need) => `${need.currency}-BRL`))],
      minusDays(dates[0], FX_LOOKBACK_DAYS),
      dates[dates.length - 1],
    );
    const found: FxRateOnOrBefore[] = [];

    for (const need of needs) {
      const floor = minusDays(need.date, FX_LOOKBACK_DAYS);
      const pair = `${need.currency}-BRL`;
      const row = rows
        .filter((item) => item.pair === pair && item.date <= need.date && item.date >= floor)
        .sort((a, b) => b.date.localeCompare(a.date))[0];

      if (row) {
        found.push({ currency: need.currency, date: need.date, rate: row.rate });
      }
    }

    return found;
  }
}
