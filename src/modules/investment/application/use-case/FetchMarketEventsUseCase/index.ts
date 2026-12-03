import { Inject, Injectable } from '@nestjs/common';

import { SourceChain } from '@investment/application/service/SourceChain';
import { CorporateEventUpsert } from '@investment/domain/entity/CorporateEventEntity';
import { IncomeEventUpsert } from '@investment/domain/entity/IncomeEntity';
import { InvestmentCorporateEventType, InvestmentIncomeType } from '@investment/domain/enum';
import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { IMarketDataRepository, IQuoteRepository, QuoteKey } from '@investment/domain/repository';
import { eventKey } from '@investment/domain/service/EventSourcePriority';
import { addDays, marketDateOf } from '@investment/domain/service/MarketDate';
import { UseCase } from '@shared/application/use-case/types';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import {
  IB3Events,
  IFinnhubQuotes,
  INasdaqQuotes,
  IYahooQuotes,
  MarketEvents,
  NasdaqDividend,
  QuoteSourceLimitError,
} from '@shared/infra/quotes/types';

import { sortOldestFirst } from '../../service/QuoteFetcher';

// One advisory lock for the fetch, so two instances never ask the same sources at the same time.
const LOCK_KEY = 132001;
const TRACK_WINDOW_DAYS = 30;
// fix-8 FR 9: only a dividend whose ex-date is this recent can still be waiting for its payment date.
const PAYMENT_DATE_WINDOW_DAYS = 90;
// fix-8 FR 9: the NASDAQ amount matches the event amount within 1%.
const AMOUNT_TOLERANCE = 0.01;

export interface MarketEventsFetched {
  corporate: CorporateEventUpsert[];
  income: IncomeEventUpsert[];
  keys: QuoteKey[];
}

function withinTolerance(candidate: string, reference: string): boolean {
  const base = Number(reference);

  return base > 0 && Math.abs(Number(candidate) - base) / base <= AMOUNT_TOLERANCE;
}

// Spec 132 FR 5, 8, 13: ONE provider call per ticker feeds both the income step (107) and the corporate step (108).
// Tickers go oldest-fetch first; the ones a provider did not return move on to the next provider of the chain and the
// ones nobody returned keep their old `fetched_at`. Reads never call a provider; this is the only path.
@Injectable()
export class FetchMarketEventsUseCase implements UseCase<MarketEventsFetched> {
  constructor(
    @Inject('IQuoteRepository') private readonly quotes: IQuoteRepository,
    @Inject('IMarketDataRepository') private readonly marketData: IMarketDataRepository,
    @Inject('IB3Events') private readonly b3: IB3Events,
    @Inject('IYahooQuotes') private readonly yahoo: IYahooQuotes,
    @Inject('INasdaqQuotes') private readonly nasdaq: INasdaqQuotes,
    @Inject('IFinnhubQuotes') private readonly finnhub: IFinnhubQuotes,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly chain: SourceChain,
  ) {}

  private async eventsOf(
    provider: MarketDataProvider,
    market: QuoteMarket,
    ticker: string,
  ): Promise<MarketEvents> {
    switch (provider) {
      case MarketDataProvider.B3:
        return this.b3.getEvents(ticker);
      case MarketDataProvider.FINNHUB:
        return this.finnhub.getEvents(ticker);
      default:
        return this.yahoo.getEvents(ticker, market);
    }
  }

  async execute(): Promise<MarketEventsFetched> {
    let fetched: MarketEventsFetched = { corporate: [], income: [], keys: [] };
    await this.quotes.runExclusive(LOCK_KEY, async () => {
      fetched = await this.run();
    });
    return fetched;
  }
  // One provider, the asked tickers, one after the other. A ticker that fails is left for the next provider; a limit
  // answer stops the provider for this run; when nothing at all came back the error is rethrown.
  private async fetchFrom(
    provider: MarketDataProvider,
    market: QuoteMarket,
    asked: string[],
  ): Promise<Map<string, MarketEvents>> {
    const found = new Map<string, MarketEvents>();
    let lastError: unknown;
    for (const ticker of asked) {
      try {
        found.set(ticker, await this.eventsOf(provider, market, ticker));
      } catch (error) {
        lastError = error;
        if (error instanceof QuoteSourceLimitError) {
          break;
        }
      }
    }
    if (found.size === 0 && lastError) {
      throw lastError;
    }
    return found;
  }
  // fix-8 FR 9: a US cash event without a payment date (Yahoo never returns one) takes it from the NASDAQ chain when
  // the ex-date is the same and the amount per unit is within 1%. The event keeps its `source`; no match, no date.
  private async dividendsOf(asked: string[]): Promise<Map<string, NasdaqDividend[]>> {
    const found = new Map<string, NasdaqDividend[]>();
    let lastError: unknown;
    for (const ticker of asked) {
      try {
        found.set(ticker, await this.nasdaq.getDividends(ticker));
      } catch (error) {
        lastError = error;
        if (error instanceof QuoteSourceLimitError) {
          break;
        }
      }
    }
    if (found.size === 0 && lastError) {
      throw lastError;
    }
    return found;
  }

  private async fillPaymentDates(income: IncomeEventUpsert[], today: string): Promise<void> {
    const since = addDays(today, -PAYMENT_DATE_WINDOW_DAYS);
    const waiting = income.filter(
      (event) =>
        event.market === QuoteMarket.US && event.paymentDate === null && event.exDate >= since,
    );
    const tickers = [...new Set(waiting.map((event) => event.ticker))];
    if (tickers.length === 0) {
      return;
    }
    const answer = await this.chain.run<NasdaqDividend[]>({
      caller: 'JOB',
      fetch: async (_provider, asked) => this.dividendsOf(asked),
      kind: MarketDataKind.INCOME_PAYMENT_DATE,
      market: QuoteMarket.US,
      tickers,
    });
    for (const event of waiting) {
      const dividends = answer.found.get(event.ticker)?.value ?? [];
      const match = dividends.find(
        (dividend) =>
          dividend.paymentDate !== null &&
          dividend.exDate === event.exDate &&
          withinTolerance(dividend.amountPerUnit, event.amountPerUnit),
      );
      if (match) {
        event.paymentDate = match.paymentDate;
      }
    }
  }

  private async run(): Promise<MarketEventsFetched> {
    const now = new Date();
    const today = marketDateOf(now, QuoteMarket.B3);
    const tracked = await this.quotes.findTrackedSymbols(addDays(today, -TRACK_WINDOW_DAYS));
    const keys = tracked.map(({ market, ticker }) => ({ market, ticker }));
    const stored = await this.marketData.findEventFetches(keys);
    const fetchedAt = new Map(stored.map((row) => [`${row.market}:${row.ticker}`, row.fetchedAt]));
    const ordered = sortOldestFirst(
      tracked.map((symbol) => ({
        ...symbol,
        fetchedAt: fetchedAt.get(`${symbol.market}:${symbol.ticker}`) ?? null,
      })),
    );
    const result: MarketEventsFetched = { corporate: [], income: [], keys };
    let failedCount = 0;
    for (const market of [QuoteMarket.B3, QuoteMarket.US]) {
      const tickers = ordered.filter((symbol) => symbol.market === market).map((s) => s.ticker);
      if (tickers.length === 0) {
        continue;
      }
      const answer = await this.chain.run<MarketEvents>({
        caller: 'JOB',
        fetch: async (provider, asked) => this.fetchFrom(provider, market, asked),
        kind: MarketDataKind.INCOME,
        market,
        tickers,
      });
      let lastProvider: MarketDataProvider | undefined;
      for (const [ticker, { provider, value }] of answer.found) {
        const source = provider.toLowerCase();
        lastProvider = provider;
        result.income.push(
          ...value.income.map((event) => ({
            amountPerUnit: event.amountPerUnit,
            currency: event.currency,
            eventKey: eventKey({ date: event.exDate, market, ticker, type: event.type }),
            exDate: event.exDate,
            fetchedAt: now,
            market,
            paymentDate: event.paymentDate,
            source,
            ticker,
            type: event.type as InvestmentIncomeType,
          })),
        );
        result.corporate.push(
          ...value.corporate.map((event) => ({
            bonusPercent: event.bonusPercent ?? null,
            bonusUnitCost: event.bonusUnitCost ?? null,
            currency: event.currency,
            eventKey: eventKey({ date: event.recordDate, market, ticker, type: event.type }),
            fetchedAt: now,
            market,
            ratioFrom: event.ratioFrom ?? null,
            ratioTo: event.ratioTo ?? null,
            recordDate: event.recordDate,
            source,
            ticker,
            type: event.type as InvestmentCorporateEventType,
          })),
        );
      }
      if (market === QuoteMarket.US) {
        await this.fillPaymentDates(result.income, today);
      }
      await this.marketData.markEventsFetched(
        [...answer.found.keys()].map((ticker) => ({ market, ticker })),
        now,
      );
      await this.marketData.markEventErrors(
        answer.failed.map((ticker) => ({ market, ticker })),
        now,
      );
      if (lastProvider) {
        await this.marketData.saveAnswer({
          answeredAt: now,
          kind: MarketDataKind.CORPORATE,
          market,
          provider: lastProvider,
        });
      }
      failedCount += answer.failed.length;
    }
    if (failedCount > 0) {
      // Never a ticker, never a token.
      this.logger.log(LogLevel.WARN, 'Market events could not be fetched for some tickers', {
        failed: failedCount,
        module: 'FetchMarketEventsUseCase',
      });
    }
    return result;
  }
}
