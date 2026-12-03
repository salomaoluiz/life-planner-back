import { Inject, Injectable } from '@nestjs/common';

import { ProviderUsage } from '@investment/domain/entity/MarketDataEntity';
import { MarketDataCaller, MarketDataProvider } from '@investment/domain/enum/MarketData';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { IMarketDataRepository } from '@investment/domain/repository';
import { marketDateOf } from '@investment/domain/service/MarketDate';
import { isQuotaOpen } from '@investment/domain/service/QuotaRule';
import { EnvService } from '@shared/infra/env/env.service';

// Spec 132: `YYYY-MM` of the São Paulo calendar, the month of the quota counters.
export function monthOf(now: Date): string {
  return marketDateOf(now, QuoteMarket.B3).slice(0, 7);
}

const FAILURES_TO_OPEN = 3;

// What one run knows about the providers: loaded once (ONE query), updated locally after every reported call.
export class MarketDataSession {
  constructor(
    private readonly usage: Map<string, ProviderUsage>,
    private readonly repository: IMarketDataRepository,
    private readonly env: EnvService,
    readonly caller: MarketDataCaller,
    readonly now: Date,
  ) {}

  // Env turn-off, missing token, open circuit or quota rule (FR 3, 10, 11, 12).
  isAllowed(provider: MarketDataProvider): boolean {
    if (!isProviderEnabled(this.env, provider)) {
      return false;
    }

    const usage = this.usage.get(provider);

    if (usage?.circuitOpenUntil && usage.circuitOpenUntil.getTime() > this.now.getTime()) {
      return false;
    }

    return isQuotaOpen({
      caller: this.caller,
      calls: usage?.calls ?? 0,
      limit: limitOf(this.env, provider),
      sharePercent: this.env.brapiJobSharePercent,
    });
  }

  private nextCircuit(
    current: ProviderUsage | undefined,
    errorCode: string | undefined,
    opens: boolean,
  ): Date | null {
    if (!errorCode) {
      return null;
    }
    if (opens) {
      return new Date(this.now.getTime() + this.env.marketDataCircuitMinutes * 60_000);
    }

    return current?.circuitOpenUntil ?? null;
  }

  // One HTTP call: counter, last success/error, failures and circuit, in memory and in the database.
  async report(provider: string, errorCode?: string): Promise<void> {
    const month = monthOf(this.now);
    const current = this.usage.get(provider);
    const failures = errorCode ? (current?.consecutiveFailures ?? 0) + 1 : 0;
    const limitReached = errorCode === 'LIMIT';
    const opens = errorCode !== undefined && (limitReached || failures >= FAILURES_TO_OPEN);

    this.usage.set(provider, {
      calls: (current?.calls ?? 0) + 1,
      circuitOpenUntil: this.nextCircuit(current, errorCode, opens),
      consecutiveFailures: failures,
      lastError: errorCode ?? current?.lastError ?? null,
      lastErrorAt: errorCode ? this.now : (current?.lastErrorAt ?? null),
      lastSuccessAt: errorCode ? (current?.lastSuccessAt ?? null) : this.now,
      month,
      provider,
    });

    await this.repository.recordCall({
      at: this.now,
      circuitMinutes: this.env.marketDataCircuitMinutes,
      errorCode,
      limitReached,
      month,
      provider,
    });
  }
}

export function isProviderEnabled(env: EnvService, provider: MarketDataProvider): boolean {
  switch (provider) {
    case MarketDataProvider.B3:
      return env.b3EventsEnabled;
    case MarketDataProvider.BRAPI:
      return Boolean(env.brapiToken);
    case MarketDataProvider.FINNHUB:
      return Boolean(env.finnhubToken);
    case MarketDataProvider.NASDAQ:
      return env.nasdaqEnabled;
    case MarketDataProvider.PTAX:
      return env.ptaxEnabled;
    case MarketDataProvider.YAHOO:
      return env.yahooEnabled;
    default:
      return true;
  }
}

// Only brapi has a monthly limit today (FR 10).
export function limitOf(env: EnvService, provider: MarketDataProvider): null | number {
  return provider === MarketDataProvider.BRAPI ? env.brapiMonthlyLimit : null;
}

@Injectable()
export class MarketDataGate {
  constructor(
    @Inject('IMarketDataRepository') private readonly repository: IMarketDataRepository,
    private readonly env: EnvService,
  ) {}

  async open(caller: MarketDataCaller, now: Date = new Date()): Promise<MarketDataSession> {
    const rows = await this.repository.findUsage(monthOf(now));

    return new MarketDataSession(
      new Map(rows.map((row) => [row.provider, row])),
      this.repository,
      this.env,
      caller,
      now,
    );
  }
}
