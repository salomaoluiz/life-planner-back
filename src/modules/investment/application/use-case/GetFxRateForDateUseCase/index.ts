import { HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';

import { FxRateForDateInput, FxRateForDateSchema } from '@investment/application/dto/Quotes';
import { IQuoteRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { FxQuote, IFxRates, IPtaxRates } from '@shared/infra/quotes/types';
import { validate } from '@shared/infra/validation';

export const FX_RATE_UNAVAILABLE_CODE = 'FX_RATE_UNAVAILABLE';
export const FX_RATE_LIMIT_PER_MINUTE = 30;
const WINDOW_MS = 60_000;

export interface FxRateForDateView {
  currency: string;
  date: string;
  quotedAt: Date;
  rate: string;
  source: string;
}

// Spec 145 FR 12: stored `fx_rate_history` row of the pair and day, else AwesomeAPI (live quote for today, daily history
// before), else PTAX of the day or the last business day before it; every fetched rate is stored once per pair and day.
// A future date reads today's rate. At most 30 reads per user per minute (in memory, like the 104 refresh cooldown).
@Injectable()
export class GetFxRateForDateUseCase implements UseCaseWithParams<
  FxRateForDateInput,
  FxRateForDateView
> {
  private readonly calls = new Map<string, number[]>();

  constructor(
    @Inject('IFxRates') private readonly awesome: IFxRates,
    @Inject('IPtaxRates') private readonly ptax: IPtaxRates,
    @Inject('IQuoteRepository') private readonly quotes: IQuoteRepository,
  ) {}

  private consume(userId: string): void {
    const now = Date.now();
    const recent = (this.calls.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);

    if (recent.length >= FX_RATE_LIMIT_PER_MINUTE) {
      throw new HttpException(
        {
          message: 'Too many rate requests',
          retryAfterSeconds: Math.ceil((WINDOW_MS - (now - recent[0])) / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.calls.set(userId, [...recent, now]);
  }

  async execute(params: FxRateForDateInput): Promise<FxRateForDateView> {
    const input = validate(FxRateForDateSchema, params);

    this.consume(input.userId);

    const date = input.date > input.today ? input.today : input.date;
    const pair = `${input.currency}-BRL`;
    const [stored] = await this.quotes.findFxHistory(pair, date, date);

    if (stored) {
      return {
        currency: input.currency,
        date: input.date,
        quotedAt: new Date(`${date}T00:00:00.000Z`),
        rate: stored.rate,
        source: stored.source,
      };
    }

    const quote = await this.fetch(input.currency, date);

    await this.quotes.saveFxHistory([{ date, pair, rate: quote.rate, source: quote.source }]);

    return {
      currency: input.currency,
      date: input.date,
      quotedAt: quote.quotedAt,
      rate: quote.rate,
      source: quote.source,
    };
  }

  private async fetch(currency: string, date: string): Promise<FxQuote> {
    try {
      return await this.awesome.getDailyRate(currency, date);
    } catch {
      // The next provider of the chain answers.
    }

    try {
      return await this.ptax.getDailyRate(currency, date);
    } catch {
      throw new NotFoundException({
        code: FX_RATE_UNAVAILABLE_CODE,
        message: 'No rate available for this currency and date',
        statusCode: 404,
      });
    }
  }
}
