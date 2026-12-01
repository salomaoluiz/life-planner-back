import { Inject, Injectable } from '@nestjs/common';

import { FxRateEntity, QuoteUpsert, TrackedSymbol } from '@investment/domain/entity/QuoteEntity';
import {
  MarketDataCaller,
  MarketDataKind,
  MarketDataProvider,
} from '@investment/domain/enum/MarketData';
import { QuoteMarket, QuoteSource } from '@investment/domain/enum/QuoteMarket';
import { IMarketDataRepository, IQuoteRepository } from '@investment/domain/repository';
import { marketDateOf } from '@investment/domain/service/MarketDate';
import { Decimal8 } from '@shared/infra/decimal';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import {
  IBrapiQuotes,
  IFinnhubQuotes,
  IFxRates,
  IPtaxRates,
  IYahooQuotes,
  QuoteResult,
} from '@shared/infra/quotes/types';

import { USD_BRL } from '../QuoteContext';
import { SourceChain } from '../SourceChain';

export interface MarketOutcome {
  failed: string[];
  fetched: number;
  // Tickers no provider returned (spec 132 FR 4); on a close run they feed the push of FR 21.
  missing: string[];
}

const CURRENCY: Record<QuoteMarket, string> = { [QuoteMarket.B3]: 'BRL', [QuoteMarket.US]: 'USD' };
const SOURCE: Record<string, QuoteSource> = {
  [MarketDataProvider.BRAPI]: QuoteSource.BRAPI,
  [MarketDataProvider.FINNHUB]: QuoteSource.FINNHUB,
  [MarketDataProvider.YAHOO]: QuoteSource.YAHOO,
};

// Oldest `fetched_at` first (never fetched first, ties by ticker), so a run that stops early leaves the symbols
// it skipped at the front of the next one (spec 104 FR 7).
export function sortOldestFirst(symbols: TrackedSymbol[]): TrackedSymbol[] {
  return [...symbols].sort((a, b) => {
    const left = a.fetchedAt?.getTime() ?? -Infinity;
    const right = b.fetchedAt?.getTime() ?? -Infinity;

    if (left === right) {
      return a.ticker.localeCompare(b.ticker);
    }

    return left < right ? -1 : 1;
  });
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }

  return batches;
}
// Prices reach the database with exactly 8 places, whatever notation the API used.
function normalizePrice(value: string): string {
  return Number(value).toFixed(8);
}
function optionalPrice(value: null | string): null | string {
  return value === null ? null : normalizePrice(value);
}

@Injectable()
export class QuoteFetcher {
  constructor(
    @Inject('IBrapiQuotes') private readonly brapi: IBrapiQuotes,
    @Inject('IFinnhubQuotes') private readonly finnhub: IFinnhubQuotes,
    @Inject('IYahooQuotes') private readonly yahoo: IYahooQuotes,
    @Inject('IFxRates') private readonly fx: IFxRates,
    @Inject('IPtaxRates') private readonly ptax: IPtaxRates,
    @Inject('IQuoteRepository') private readonly repository: IQuoteRepository,
    @Inject('IMarketDataRepository') private readonly marketData: IMarketDataRepository,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly chain: SourceChain,
    private readonly env: EnvService,
  ) {}

  // USD-BRL: AwesomeAPI, then PTAX. A failure keeps the previous rate and logs one warning.
  async fetchFx(now: Date, caller: MarketDataCaller = 'JOB'): Promise<FxRateEntity | null> {
    try {
      const { value: quote } = await this.chain.runOne({
        caller,
        fetch: async (provider) =>
          provider === MarketDataProvider.PTAX ? this.ptax.getUsdBrl() : this.fx.getUsdBrl(),
        kind: MarketDataKind.FX,
        market: 'FX',
      });
      const rate = {
        pair: USD_BRL,
        quotedAt: quote.quotedAt,
        rate: quote.rate,
        source: quote.source,
      };

      await this.repository.saveFx(rate);
      await this.repository.saveFxHistory([
        {
          date: marketDateOf(quote.quotedAt, QuoteMarket.B3),
          pair: USD_BRL,
          rate: quote.rate,
          source: quote.source,
        },
      ]);

      return rate;
    } catch (error) {
      this.warn('fx', 1, error, now);

      return null;
    }
  }

  // Spec 132: oldest `fetched_at` first, through the chain of the market. Tickers the first provider did not return
  // go to the next one in the same run; the ones nobody returned keep their old data and fetch time.
  async fetchMarket(
    market: QuoteMarket,
    symbols: TrackedSymbol[],
    options: { caller?: MarketDataCaller; closeRun: boolean; now: Date },
  ): Promise<MarketOutcome> {
    const { closeRun, now } = options;
    const tickers = sortOldestFirst(symbols).map((symbol) => symbol.ticker);
    const result = await this.chain.run<QuoteResult>({
      caller: options.caller ?? 'JOB',
      fetch: async (provider, asked) => this.fetchFrom(provider, market, asked),
      kind: closeRun ? MarketDataKind.QUOTE_CLOSE : MarketDataKind.QUOTE_INTRADAY,
      market,
      tickers,
    });
    const byProvider = new Map<MarketDataProvider, QuoteResult[]>();

    for (const { provider, value } of result.found.values()) {
      byProvider.set(provider, [...(byProvider.get(provider) ?? []), value]);
    }
    for (const [provider, results] of byProvider) {
      await this.save(market, results, now, SOURCE[provider]);
    }

    if (result.failed.length > 0) {
      await this.repository.markQuoteErrors(
        result.failed.map((ticker) => ({ market, ticker })),
        now,
      );
      this.warn(market, symbols.length, new Error('every provider failed'), now);
    }

    if (closeRun) {
      await this.repository.markMissing(result.missing.map((ticker) => ({ market, ticker })));
      await this.marketData.saveCloseOutcome({
        date: marketDateOf(now, market),
        market,
        missing: result.missing.length,
      });
    }

    return { failed: result.failed, fetched: result.found.size, missing: result.missing };
  }

  // The latest quote and today's history row (the close run just leaves the last one of the day).
  async save(
    market: QuoteMarket,
    results: QuoteResult[],
    now: Date,
    source: QuoteSource,
  ): Promise<void> {
    if (results.length === 0) {
      return;
    }

    const rows: QuoteUpsert[] = results.map((result) => ({
      changePercent: result.changePercent === null ? null : Number(result.changePercent).toFixed(4),
      currency: CURRENCY[market],
      dayHigh: optionalPrice(result.dayHigh),
      dayLow: optionalPrice(result.dayLow),
      logoUrl: result.logoUrl,
      market,
      name: result.name,
      previousClose: optionalPrice(result.previousClose),
      price: normalizePrice(result.price),
      quotedAt: result.quotedAt,
      source,
      ticker: result.ticker,
    }));

    await this.repository.saveQuotes(rows, now);
    await this.repository.saveHistory(
      rows.map((row) => ({
        close: Decimal8.parse(row.price),
        date: marketDateOf(row.quotedAt, market),
        market,
        source,
        ticker: row.ticker,
      })),
    );
  }

  // ONE provider, the asked tickers: brapi in chunks of the batch size (a failing chunk after some answers keeps
  // them and leaves the rest to the next provider), Yahoo and Finnhub one symbol per call inside the wrapper.
  private async fetchFrom(
    provider: MarketDataProvider,
    market: QuoteMarket,
    asked: string[],
  ): Promise<Map<string, QuoteResult>> {
    const found = new Map<string, QuoteResult>();
    function collect(results: QuoteResult[]): void {
      for (const result of results) {
        if (asked.includes(result.ticker)) {
          found.set(result.ticker, result);
        }
      }
    }

    if (provider === MarketDataProvider.YAHOO) {
      collect(await this.yahoo.getQuotes(asked, market));
    } else if (provider === MarketDataProvider.FINNHUB) {
      let lastError: unknown;

      for (const ticker of asked) {
        try {
          collect(await this.finnhub.getQuotes([ticker]));
        } catch (error) {
          lastError = error;
        }
      }

      if (found.size === 0 && lastError) {
        throw lastError;
      }
    } else {
      for (const batch of chunk(asked, this.env.investmentQuotesBrapiBatchSize)) {
        try {
          collect(await this.brapi.getQuotes(batch));
        } catch (error) {
          if (found.size === 0) {
            throw error;
          }

          break;
        }
      }
    }

    return found;
  }

  // One warning per source and run; never the token, never an owner.
  private warn(source: string, symbols: number, error: unknown, now: Date): void {
    this.logger.log(LogLevel.WARN, `Quote source ${source} failed`, {
      at: now.toISOString(),
      error: error instanceof Error ? error.message : 'unknown',
      module: 'QuoteFetcher',
      symbols,
    });
  }
}
