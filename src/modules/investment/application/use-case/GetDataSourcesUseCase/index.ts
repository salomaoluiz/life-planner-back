import { Inject, Injectable } from '@nestjs/common';

import { GetDataSourcesInput, GetDataSourcesSchema } from '@investment/application/dto/DataSources';
import { DataSourceAccess } from '@investment/application/service/DataSourceAccess';
import {
  isProviderEnabled,
  limitOf,
  monthOf,
} from '@investment/application/service/MarketDataGate';
import { ProviderUsage } from '@investment/domain/entity/MarketDataEntity';
import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';
import { IMarketDataRepository } from '@investment/domain/repository';
import { quotaState } from '@investment/domain/service/QuotaRule';
import { allChains, kindsServedBy } from '@investment/domain/service/SourceChains';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { validate } from '@shared/infra/validation';

export interface DataSourcesView {
  kinds: KindView[];
  month: string;
  providers: ProviderView[];
  resetsOn: string;
}
export interface KindView {
  chain: MarketDataProvider[];
  kind: MarketDataKind;
  lastAnsweredAt: Date | null;
  lastProvider: MarketDataProvider | null;
  market: string;
}
export type ProviderStatus =
  | 'ACTIVE'
  | 'DISABLED'
  | 'EXHAUSTED'
  | 'FAILING'
  | 'RESERVED'
  | 'STANDBY';
export interface ProviderView {
  calls: number;
  jobSharePercent: null | number;
  lastError: null | string;
  lastErrorAt: Date | null;
  lastSuccessAt: Date | null;
  limit: null | number;
  official: boolean;
  provider: MarketDataProvider;
  serves: MarketDataKind[];
  status: ProviderStatus;
}

const ORDER: MarketDataProvider[] = [
  MarketDataProvider.BRAPI,
  MarketDataProvider.FINNHUB,
  MarketDataProvider.YAHOO,
  MarketDataProvider.B3,
  MarketDataProvider.NASDAQ,
  MarketDataProvider.AWESOMEAPI,
  MarketDataProvider.PTAX,
];
// Spec 132 FR 18: unofficial means "no contract or key": Yahoo's and AwesomeAPI's endpoints.
const UNOFFICIAL = new Set<MarketDataProvider>([
  MarketDataProvider.AWESOMEAPI,
  MarketDataProvider.NASDAQ,
  MarketDataProvider.YAHOO,
]);
const DAY_MS = 24 * 60 * 60 * 1000;

// The first day of the month after `month` (`YYYY-MM`).
function resetDate(month: string): string {
  const [year, number] = month.split('-').map(Number);

  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, '0')}-01`;
}

// Spec 132 FR 18: where each kind of data comes from and how much of each quota is left. Three reads: assets (the
// access rule), usage of the month and the last answers.
@Injectable()
export class GetDataSourcesUseCase implements UseCaseWithParams<
  GetDataSourcesInput,
  DataSourcesView
> {
  constructor(
    @Inject('IMarketDataRepository') private readonly marketData: IMarketDataRepository,
    private readonly access: DataSourceAccess,
    private readonly env: EnvService,
  ) {}

  async execute(params: GetDataSourcesInput): Promise<DataSourcesView> {
    const input = validate(GetDataSourcesSchema, params);

    await this.access.assertInvestor(input.accessibleOwners);

    const now = new Date();
    const month = monthOf(now);
    const [usage, answers] = await Promise.all([
      this.marketData.findUsage(month),
      this.marketData.findAnswers(),
    ]);
    const usageOf = new Map(usage.map((row) => [row.provider, row]));
    const recent = new Set(
      answers
        .filter((answer) => now.getTime() - answer.answeredAt.getTime() < DAY_MS)
        .map((answer) => answer.provider),
    );

    return {
      kinds: allChains().map(({ chain, kind, market }) => {
        const answer = answers.find((row) => row.kind === kind && row.market === market);

        return {
          chain,
          kind,
          lastAnsweredAt: answer?.answeredAt ?? null,
          lastProvider: (answer?.provider as MarketDataProvider | undefined) ?? null,
          market,
        };
      }),
      month,
      providers: ORDER.map((provider) =>
        this.providerView(provider, usageOf.get(provider), recent.has(provider), now),
      ),
      resetsOn: resetDate(month),
    };
  }

  private providerView(
    provider: MarketDataProvider,
    usage: ProviderUsage | undefined,
    answeredRecently: boolean,
    now: Date,
  ): ProviderView {
    const limit = limitOf(this.env, provider);
    const calls = usage?.calls ?? 0;

    return {
      calls,
      jobSharePercent: limit === null ? null : this.env.brapiJobSharePercent,
      lastError: usage?.lastError ?? null,
      lastErrorAt: usage?.lastErrorAt ?? null,
      lastSuccessAt: usage?.lastSuccessAt ?? null,
      limit,
      official: !UNOFFICIAL.has(provider),
      provider,
      serves: kindsServedBy(provider),
      status: this.statusOf(provider, usage, limit, answeredRecently, now),
    };
  }

  private statusOf(
    provider: MarketDataProvider,
    usage: ProviderUsage | undefined,
    limit: null | number,
    answeredRecently: boolean,
    now: Date,
  ): ProviderStatus {
    if (!isProviderEnabled(this.env, provider)) {
      return 'DISABLED';
    }
    if (usage?.circuitOpenUntil && usage.circuitOpenUntil.getTime() > now.getTime()) {
      return 'FAILING';
    }

    const quota = quotaState({
      calls: usage?.calls ?? 0,
      limit,
      sharePercent: this.env.brapiJobSharePercent,
    });

    if (quota !== 'OK') {
      return quota;
    }

    return answeredRecently ? 'ACTIVE' : 'STANDBY';
  }
}
