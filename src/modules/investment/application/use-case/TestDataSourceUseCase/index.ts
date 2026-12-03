import { ConflictException, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';

import { TestDataSourceInput, TestDataSourceSchema } from '@investment/application/dto/DataSources';
import { DataSourceAccess } from '@investment/application/service/DataSourceAccess';
import { isProviderEnabled } from '@investment/application/service/MarketDataGate';
import { SourceChain } from '@investment/application/service/SourceChain';
import { MarketDataProvider } from '@investment/domain/enum/MarketData';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import {
  errorCodeOf,
  IB3Events,
  IBrapiQuotes,
  IFinnhubQuotes,
  IFxRates,
  INasdaqQuotes,
  IPtaxRates,
  IYahooQuotes,
} from '@shared/infra/quotes/types';
import { validate } from '@shared/infra/validation';

export const PROVIDER_DISABLED_CODE = 'PROVIDER_DISABLED';
export const TEST_TOO_SOON_CODE = 'REFRESH_TOO_SOON';
const COOLDOWN_MS = 60_000;

export interface DataSourceTestResult {
  error: null | string;
  latencyMs: number;
  ok: boolean;
}

// Spec 132 FR 19: one quote call for a fixed public ticker (B3 `PETR4`, US `AAPL`, FX USD-BRL, B3 events `PETR`),
// counted in the quota as a user action, 1 per user per minute (in memory, like the quote refresh of spec 104).
@Injectable()
export class TestDataSourceUseCase implements UseCaseWithParams<
  TestDataSourceInput,
  DataSourceTestResult
> {
  private readonly lastCall = new Map<string, number>();

  constructor(
    @Inject('IBrapiQuotes') private readonly brapi: IBrapiQuotes,
    @Inject('IFinnhubQuotes') private readonly finnhub: IFinnhubQuotes,
    @Inject('INasdaqQuotes') private readonly nasdaq: INasdaqQuotes,
    @Inject('IYahooQuotes') private readonly yahoo: IYahooQuotes,
    @Inject('IB3Events') private readonly b3: IB3Events,
    @Inject('IFxRates') private readonly fx: IFxRates,
    @Inject('IPtaxRates') private readonly ptax: IPtaxRates,
    private readonly access: DataSourceAccess,
    private readonly chain: SourceChain,
    private readonly env: EnvService,
  ) {}

  async execute(params: TestDataSourceInput): Promise<DataSourceTestResult> {
    const input = validate(TestDataSourceSchema, params);

    await this.access.assertInvestor(input.accessibleOwners);

    if (!isProviderEnabled(this.env, input.provider)) {
      throw new ConflictException({
        code: PROVIDER_DISABLED_CODE,
        message: 'This source is turned off',
      });
    }

    const now = Date.now();
    const last = this.lastCall.get(input.userId);

    if (last !== undefined && now - last < COOLDOWN_MS) {
      throw new HttpException(
        {
          code: TEST_TOO_SOON_CODE,
          message: 'This source was tested a moment ago',
          retryAfterSeconds: Math.ceil((COOLDOWN_MS - (now - last)) / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.lastCall.set(input.userId, now);

    const started = Date.now();

    try {
      const answered = await this.chain.callProvider(input.provider, 'USER', async () =>
        this.probe(input.provider),
      );

      if (answered === undefined) {
        return { error: 'UNAVAILABLE', latencyMs: 0, ok: false };
      }

      return { error: null, latencyMs: Date.now() - started, ok: true };
    } catch (error) {
      return { error: errorCodeOf(error), latencyMs: Date.now() - started, ok: false };
    }
  }

  private async probe(provider: MarketDataProvider): Promise<unknown> {
    switch (provider) {
      case MarketDataProvider.AWESOMEAPI:
        return this.fx.getUsdBrl();
      case MarketDataProvider.B3:
        return this.b3.getEvents('PETR4');
      case MarketDataProvider.BRAPI:
        return this.brapi.getQuotes(['PETR4']);
      case MarketDataProvider.FINNHUB:
        return this.finnhub.getQuotes(['AAPL']);
      case MarketDataProvider.NASDAQ:
        return this.nasdaq.getDividends('AAPL');
      case MarketDataProvider.PTAX:
        return this.ptax.getUsdBrl();
      default:
        return this.yahoo.getQuotes(['PETR4'], 'B3');
    }
  }
}
